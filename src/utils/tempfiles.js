import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

let TEMP_DIR = path.resolve('temp');

export function setTempDir(dir) {
  TEMP_DIR = path.resolve(dir);
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}
export function getTempDir() {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  return TEMP_DIR;
}

export function tempPath(ext = '') {
  const name = crypto.randomBytes(8).toString('hex') + (ext ? `.${ext.replace(/^\./, '')}` : '');
  return path.join(getTempDir(), name);
}

/**
 * Menyediakan folder sementara, lalu menghapusnya setelah selesai (sukses atau gagal).
 * @template T
 * @param {(dir:string)=>Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTempDir(fn) {
  const dir = path.join(getTempDir(), 'job-' + crypto.randomBytes(6).toString('hex'));
  await fsp.mkdir(dir, { recursive: true });
  try {
    return await fn(dir);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Hapus file/folder yang lebih tua dari maxAgeMs. */
export async function cleanupOld(dir, maxAgeMs, { skip = [] } = {}) {
  let removed = 0;
  let entries = [];
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  const now = Date.now();
  for (const e of entries) {
    if (skip.includes(e.name) || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    try {
      const st = await fsp.stat(p);
      if (now - st.mtimeMs > maxAgeMs) {
        await fsp.rm(p, { recursive: true, force: true });
        removed++;
      }
    } catch {
      /* diabaikan */
    }
  }
  return removed;
}
