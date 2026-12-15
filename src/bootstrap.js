import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './config/env.js';
import { createLogger } from './utils/logger.js';
import { setTempDir } from './utils/tempfiles.js';
import { JobLimiter } from './utils/jobs.js';
import { openDb } from './database/db.js';
import { createRepos } from './database/repositories/index.js';
import { CloudApiAdapter } from './adapters/cloudApi.js';
import { ConsoleAdapter } from './adapters/console.js';
import { BaileysAdapter } from './adapters/baileys/index.js';
import { assertAdapter } from './adapters/adapter.js';
import { OutboxService } from './services/queue/outbox.js';
import { InboundProcessor } from './services/queue/inbound.js';
import { AdminNotifier } from './services/queue/notifier.js';
import { QuotaService } from './services/quota/index.js';
import { AiService } from './services/ai/index.js';
import { AvService } from './services/multimedia/av.js';
import { TtsService, SttService } from './services/multimedia/speech.js';
import { OcrService } from './services/multimedia/ocr.js';
import { CurrencyService } from './services/tools/currency.js';
import { WeatherService } from './services/tools/weather.js';
import { loadRegistry } from './commands/registry.js';
import { createMessageHandler } from './handlers/messageHandler.js';
import { RateLimiter } from './middleware/rateLimit.js';
import { CooldownStore } from './middleware/cooldown.js';
import { startSchedulers } from './services/maintenance.js';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Merakit seluruh komponen bot. Semua dependensi bisa diganti lewat `overrides`
 * (dipakai tes dan simulator: env, adapter, db, logger, aiProvider).
 */
export async function createApp(overrides = {}) {
  const env = overrides.env ?? loadEnv();
  const root = overrides.root ?? env.ROOT;
  const logger =
    overrides.logger ??
    createLogger({ level: env.LOG_LEVEL, dir: path.resolve(root, 'logs'), secrets: env.SECRETS });

  const dbFile = overrides.dbPath ?? path.resolve(root, env.DB_PATH);
  const paths = {
    root,
    temp: path.resolve(root, 'temp'),
    logs: path.resolve(root, 'logs'),
    data: dbFile === ':memory:' ? path.resolve(root, 'data') : path.dirname(dbFile),
    backups: path.join(dbFile === ':memory:' ? path.resolve(root, 'data') : path.dirname(dbFile), 'backups'),
    outboxMedia: path.join(dbFile === ':memory:' ? path.resolve(root, 'data') : path.dirname(dbFile), 'outbox-media'),
  };
  if (overrides.tempDir) paths.temp = overrides.tempDir;
  fs.mkdirSync(paths.temp, { recursive: true });
  setTempDir(paths.temp);

  const db = overrides.db ?? openDb(dbFile, logger);
  const repos = createRepos(db);
  if (repos.settings.get('access_mode') == null) repos.settings.set('access_mode', env.ACCESS_MODE);
  for (const n of env.ADMIN_NUMBERS) repos.users.ensure(n);

  const adapter = assertAdapter(
    overrides.adapter ??
      (env.ADAPTER === 'cloud'
        ? new CloudApiAdapter({ env, logger })
        : env.ADAPTER === 'baileys'
          ? new BaileysAdapter({ env, logger, authDir: path.resolve(root, env.WA_AUTH_DIR) })
          : new ConsoleAdapter()),
  );

  const jobs = new JobLimiter(env.MAX_CONCURRENT_JOBS);
  const outbox = new OutboxService({ env, repos, adapter, logger });
  const notifier = new AdminNotifier({ env, repos, outbox, logger });
  outbox.alert = (key, text) => notifier.notify(key, text);
  const quota = new QuotaService({ env, repos, notifier, logger });
  const ai = new AiService({ env, repos, quota, logger, provider: overrides.aiProvider ?? null });
  const av = new AvService({ jobs, timeoutMs: env.JOB_TIMEOUT_MS, logger });
  const tts = new TtsService({ env, av, quota, logger, fetchImpl: overrides.fetchImpl ?? globalThis.fetch });
  const stt = new SttService({ env, av, quota, logger, fetchImpl: overrides.fetchImpl ?? globalThis.fetch });
  const ocr = new OcrService({ env, jobs, logger, dataDir: paths.data });
  const currency = new CurrencyService({ env, fetchImpl: overrides.fetchImpl ?? globalThis.fetch });
  const weather = new WeatherService({ env, fetchImpl: overrides.fetchImpl ?? globalThis.fetch });
  const registry = await loadRegistry(path.join(SRC_DIR, 'commands'), env.COMMAND_PREFIX);

  const app = {
    env, logger, db, repos, adapter, outbox, notifier, quota, ai, av, tts, stt, ocr, jobs, registry, paths, currency, weather,
    rateLimiter: new RateLimiter({ perUserPerMin: env.RATE_USER_PER_MIN, globalPerMin: env.RATE_GLOBAL_PER_MIN }),
    cooldowns: new CooldownStore(),
    startedAt: Date.now(),
    server: null,
    stats: { webhooksReceived: 0, rejectedSignatures: 0 },
    stopSchedulers: null,
  };
  app.handleMessage = createMessageHandler(app);
  app.inbound = new InboundProcessor({ repos, logger, handle: app.handleMessage });
  // Adapter yang menerima pesan sendiri (WhatsApp Web) meneruskannya ke antrean masuk yang sama
  // dengan webhook: dedup, urutan per pengguna, middleware, dan command tidak berubah.
  if (typeof adapter.on === 'function') adapter.on('message', (m) => app.inbound.accept(m));
  // Manajer koneksi WhatsApp Web (null untuk adapter lain); dipakai dashboard.
  app.wa = adapter.connection ?? null;
  return app;
}

/** Menyalakan antrean keluar, pekerjaan terjadwal, dan melanjutkan pesan yang tertunda. */
export function startServices(app, { schedulers = true } = {}) {
  app.outbox.start();
  if (schedulers) app.stopSchedulers = startSchedulers(app);
  app.inbound.recover();
  Promise.resolve(app.adapter.start?.()).catch((err) => app.logger.error({ err: err.message }, 'adapter gagal start'));
}

export async function stopServices(app, { drainMs = 8000 } = {}) {
  app.inbound.stopAccepting();
  await app.inbound.drain(drainMs);
  app.stopSchedulers?.();
  await app.outbox.stop({ flushMs: Math.min(drainMs, 5000) });
  await app.adapter.stop?.();
  await app.ocr.terminate().catch(() => {});
}
