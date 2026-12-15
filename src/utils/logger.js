import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';

/**
 * Pembuat fungsi penyamar: menyembunyikan nilai rahasia (.env), token umum,
 * dan nomor telepon di setiap baris log sebelum ditulis.
 */
export function createMasker(secrets = []) {
  const secs = [...new Set(secrets.filter((s) => typeof s === 'string' && s.length >= 6))].sort((a, b) => b.length - a.length);
  return function mask(line) {
    let out = String(line);
    for (const s of secs) if (out.includes(s)) out = out.split(s).join('***');
    return out
      .replace(/\bEAA[A-Za-z0-9]{20,}/g, 'EAA***')
      .replace(/\bsk-[A-Za-z0-9_-]{16,}/g, 'sk-***')
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{12,}/g, 'Bearer ***')
      // deret 10-15 digit yang bukan angka JSON (tidak didahului ":" "," "[" atau ".")
      .replace(/(?<![\d:,[.])(\d{2,4})\d{4,9}(\d{3})(?!\d)/g, '$1****$2');
  };
}

/** Tujuan log harian: logs/bot-YYYY-MM-DD.log, berganti otomatis tiap hari. */
class DailyFileStream {
  constructor(dir, mask) {
    this.dir = dir;
    this.mask = mask;
    this.day = '';
    this.stream = null;
    fs.mkdirSync(dir, { recursive: true });
  }

  _ensure() {
    const day = new Date().toISOString().slice(0, 10);
    if (day !== this.day) {
      this.stream?.end();
      this.day = day;
      this.stream = fs.createWriteStream(path.join(this.dir, `bot-${day}.log`), { flags: 'a', mode: 0o600 });
      this.stream.on('error', () => {});
    }
  }

  write(line) {
    this._ensure();
    this.stream.write(this.mask(line));
  }

  end() {
    this.stream?.end();
  }
}

export function createLogger({ level = 'info', dir = 'logs', secrets = [], toConsole = true } = {}) {
  const mask = createMasker(secrets);
  const file = new DailyFileStream(dir, mask);
  const streams = [{ level, stream: file }];
  if (toConsole) streams.push({ level, stream: { write: (l) => process.stdout.write(mask(l)) } });
  const logger = pino(
    { level, base: { app: 'wa-bot' }, timestamp: pino.stdTimeFunctions.isoTime },
    pino.multistream(streams),
  );
  logger.closeFiles = () => file.end();
  logger.mask = mask;
  return logger;
}

/** Hapus file log lebih tua dari `days` hari. */
export function pruneLogs(dir, days) {
  let removed = 0;
  try {
    const cutoff = Date.now() - days * 86400000;
    for (const f of fs.readdirSync(dir)) {
      if (!/^bot-\d{4}-\d{2}-\d{2}\.log$/.test(f)) continue;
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

/** Baca n baris terakhir dari log hari ini (sudah tersamarkan karena ditulis tersamarkan). */
export function tailLog(dir, n = 20) {
  const day = new Date().toISOString().slice(0, 10);
  const p = path.join(dir, `bot-${day}.log`);
  if (!fs.existsSync(p)) return [];
  const size = fs.statSync(p).size;
  const len = Math.min(size, 256 * 1024);
  const fd = fs.openSync(p, 'r');
  const buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, size - len);
  fs.closeSync(fd);
  return buf.toString('utf8').split('\n').filter(Boolean).slice(-n);
}
