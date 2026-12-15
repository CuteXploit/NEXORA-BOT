import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import cron from 'node-cron';
import { pruneLogs } from '../utils/logger.js';
import { cleanupOld } from '../utils/tempfiles.js';
import { createReminderRunner } from './reminder/scheduler.js';
import { dayKey } from '../utils/time.js';

/** Cadangan SQLite memakai API backup yang aman saat database sedang dipakai. */
export async function backupDatabase(app, label = 'auto') {
  const dir = app.paths.backups;
  await fsp.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const file = path.join(dir, `bot-${stamp}-${label}.db`);
  await app.db.backup(file);
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* abaikan */
  }
  const removed = pruneBackups(dir, app.env.BACKUP_RETENTION_DAYS);
  app.logger.info({ file: path.basename(file), removed }, 'cadangan database dibuat');
  return { file, removed };
}

export function pruneBackups(dir, days) {
  let removed = 0;
  const cutoff = Date.now() - days * 86400000;
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!/^bot-.*\.db$/.test(f)) continue;
      const p = path.join(dir, f);
      if (fs.statSync(p).mtimeMs < cutoff) {
        fs.rmSync(p, { force: true });
        removed++;
      }
    }
  } catch {
    /* folder belum ada */
  }
  return removed;
}

export function listBackups(dir) {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => /^bot-.*\.db$/.test(f))
      .map((f) => ({ name: f, size: fs.statSync(path.join(dir, f)).size, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return [];
  }
}

/** Retensi data: riwayat pesan, memori AI, log error, dsb. sesuai pengaturan. */
export function runRetention(app) {
  const { repos, env } = app;
  const now = Date.now();
  const res = {
    messages: repos.messages.purgeOlderThan(now - env.MESSAGE_RETENTION_DAYS * 86400000),
    aiMemory: repos.ai.memory.purgeOlderThan(now - env.AI_MEMORY_TTL_HOURS * 3600000),
    errors: repos.errors.purgeOlderThan(now - 30 * 86400000),
    processed: repos.processed.purgeOlderThan(now - 7 * 86400000),
    outbox: repos.outbox.purgeFinishedOlderThan(now - 7 * 86400000),
    reminders: repos.reminders.purgeFinishedOlderThan(now - 30 * 86400000),
    usage: repos.usage.purgeOlderThanDay(dayKey(now - 90 * 86400000, env.BOT_TZ)),
    pending: repos.pending.purgeExpired(),
    logs: pruneLogs(app.paths.logs, env.LOG_RETENTION_DAYS),
  };
  app.logger.info(res, 'retensi data dijalankan');
  return res;
}

export async function cleanupFiles(app) {
  const inUse = new Set(app.repos.outbox.mediaPathsInUse().map((p) => path.basename(p)));
  const t = await cleanupOld(app.paths.temp, 60 * 60 * 1000, { skip: ['console-out'] });
  const o = await cleanupOld(app.paths.outboxMedia, 6 * 60 * 60 * 1000, { skip: [...inUse] });
  return t + o;
}

/** Pemeriksaan kesehatan: memori, antrean, dan pemeriksaan ke /health milik sendiri. */
export function createHealthMonitor(app) {
  let failures = 0;
  return async function check() {
    const { env, notifier, repos } = app;
    const mb = Math.round(process.memoryUsage().rss / 1048576);
    if (mb > env.MEMORY_ALERT_MB) notifier.notify('memory', `Memori bot ${mb} MB melewati batas ${env.MEMORY_ALERT_MB} MB. PM2 akan restart otomatis jika melewati max_memory_restart.`);
    const s = repos.outbox.stats();
    if (s.pending > env.OUTBOX_ALERT_PENDING) notifier.notify('outbox', `Antrean pesan keluar menumpuk: ${s.pending} menunggu (batas ${env.OUTBOX_ALERT_PENDING}). Cek koneksi ke Meta.`);
    if (s.dead >= 10) notifier.notify('dead', `Ada ${s.dead} pesan di dead-letter. Lihat .errors.`, { throttleMs: 6 * 3600000 });

    if (app.server?.listening) {
      try {
        const res = await fetch(`http://127.0.0.1:${env.PORT}/health`, {
          headers: { Authorization: `Bearer ${env.ADMIN_API_TOKEN}` },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        failures = 0;
      } catch (err) {
        failures++;
        app.logger.warn({ failures, err: err.message }, 'pemeriksaan /health gagal');
        if (failures >= 3) notifier.notify('selfcheck', `Pemeriksaan /health gagal ${failures}x berturut-turut (${err.message}).`);
      }
    }
    return { mb, outbox: s, failures };
  };
}

/** Semua pekerjaan terjadwal. Mengembalikan fungsi stop(). */
export function startSchedulers(app) {
  const tz = app.env.BOT_TZ;
  const tasks = [];
  const guard = (name, fn) => async () => {
    try {
      await fn();
    } catch (err) {
      app.logger.error({ err: err.message, job: name }, 'pekerjaan terjadwal gagal');
      app.repos.errors.add({ source: `cron:${name}`, message: err.message, stack: err.stack });
    }
  };

  const runReminders = createReminderRunner(app);
  const monitor = createHealthMonitor(app);
  app.healthCheck = monitor;

  tasks.push(cron.schedule('*/30 * * * * *', guard('reminders', () => runReminders()), { timezone: tz }));
  tasks.push(cron.schedule('* * * * *', guard('health', monitor), { timezone: tz }));
  tasks.push(cron.schedule('*/10 * * * *', guard('cleanup', async () => {
    await cleanupFiles(app);
    app.rateLimiter.gc();
    app.cooldowns.gc();
  }), { timezone: tz }));
  tasks.push(cron.schedule('30 4 * * *', guard('retention', () => runRetention(app)), { timezone: tz }));
  tasks.push(cron.schedule(app.env.BACKUP_CRON, guard('backup', () => backupDatabase(app, 'auto')), { timezone: tz }));

  // pengingat yang terlewat saat bot mati dikirim segera
  setTimeout(guard('reminders-boot', () => runReminders()), 1500).unref?.();

  return () => tasks.forEach((t) => t.stop());
}
