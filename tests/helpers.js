import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { createApp } from '../src/bootstrap.js';
import { ConsoleAdapter } from '../src/adapters/console.js';
import { createLogger } from '../src/utils/logger.js';

export const ADMIN = '6281111111111';
export const USER = '6282222222222';
export const USER2 = '6283333333333';

export const BASE_ENV = {
  ADMIN_NUMBERS: ADMIN,
  ADMIN_API_TOKEN: 'test-admin-token-1234567890',
  ADAPTER: 'console',
  WA_APP_SECRET: 'test-app-secret',
  WA_VERIFY_TOKEN: 'test-verify-token',
  BOT_TZ: 'Asia/Jakarta',
  RATE_USER_PER_MIN: '1000',
  RATE_GLOBAL_PER_MIN: '10000',
  PORT: '0',
};

let counter = 0;

/** Membuat bot lengkap dengan DB in-memory dan ConsoleAdapter, di folder sementara. */
export async function makeApp({ env = {}, aiProvider, fetchImpl, interactive = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wabot-test-'));
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  const e = loadEnv({ ...BASE_ENV, ...env }, { loadDotenv: false });
  const adapter = new ConsoleAdapter({ out: () => {}, outDir: path.join(root, 'console-out'), interactive });
  const logger = createLogger({ level: 'silent', toConsole: false, dir: path.join(root, 'logs'), secrets: e.SECRETS });
  const app = await createApp({ env: e, adapter, logger, dbPath: ':memory:', root, tempDir: path.join(root, 'temp'), aiProvider, fetchImpl });
  app.testRoot = root;
  return app;
}

export function cleanup(app) {
  try {
    app.logger.closeFiles?.();
    app.db.close();
  } catch {
    /* sudah ditutup */
  }
  fs.rmSync(app.testRoot, { recursive: true, force: true });
}

export function msg(from, text, extra = {}) {
  return { id: `wamid.TEST${++counter}`, from, name: null, timestamp: Date.now(), type: 'text', text, replyTo: null, ...extra };
}

/** Kirim sebuah pesan melalui handler lalu kosongkan antrean keluar. */
export async function send(app, from, text, extra = {}) {
  const m = typeof text === 'object' ? text : msg(from, text, extra);
  await app.handleMessage(m);
  await flush(app);
  return m;
}

export async function flush(app, max = 200) {
  for (let i = 0; i < max; i++) {
    const s = app.repos.outbox.stats();
    if (!s.pending && !s.sending) return;
    await app.outbox.tick();
  }
}

/** Pesan teks yang dikirim bot sejak `clear()` terakhir. */
export const texts = (app) => app.adapter.texts();
export const lastText = (app) => app.adapter.texts().at(-1);

export function registerMedia(app, id, buffer, mime = 'application/octet-stream') {
  app.adapter.registerMedia(id, { buffer, mime });
  return id;
}

export function mediaMsg(from, type, mediaId, text = '', extra = {}) {
  return msg(from, text, { type, mediaId, caption: text, mime: 'application/octet-stream', ...extra });
}
