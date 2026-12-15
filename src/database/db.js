import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrations } from './migrations/index.js';

/** Jalankan migrasi yang belum pernah dijalankan (tabel schema_version). */
export function migrate(db, logger) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_version (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at INTEGER NOT NULL
  )`);
  const done = new Set(db.prepare('SELECT version FROM schema_version').all().map((r) => r.version));
  const applied = [];
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (done.has(m.version)) continue;
    const tx = db.transaction(() => {
      m.up(db);
      db.prepare('INSERT INTO schema_version (version, name, applied_at) VALUES (?,?,?)').run(m.version, m.name, Date.now());
    });
    tx();
    applied.push(m.version);
    logger?.info({ version: m.version, name: m.name }, 'migrasi database dijalankan');
  }
  return applied;
}

/**
 * Membuka SQLite (mode WAL) dan menjalankan migrasi.
 * @param {string} file  path file atau ":memory:"
 */
export function openDb(file, logger) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db, logger);
  if (file !== ':memory:') {
    try {
      fs.chmodSync(file, 0o600);
    } catch {
      /* filesystem tanpa izin (mis. /mnt/c) */
    }
  }
  return db;
}
