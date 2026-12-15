import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { WhatsAppAdapter, normalizeOutbound, describeOutbound, isMediaType } from './adapter.js';
import { UserError } from '../utils/errors.js';

/**
 * Adapter simulasi lokal: tidak butuh akun Meta. Pesan keluar dicetak ke terminal
 * dan dicatat di `sent`; media masuk didaftarkan lewat registerMedia().
 */
export class ConsoleAdapter extends WhatsAppAdapter {
  constructor({ out = (s) => console.log(s), interactive = false, outDir = 'temp/console-out', failNext = 0 } = {}) {
    super();
    this.out = out;
    this.interactive = interactive;
    this.outDir = path.resolve(outDir);
    this.sent = [];
    this.reads = [];
    this.media = new Map();
    this.failNext = failNext; // uji: n pengiriman berikutnya gagal (retryable)
    this.counter = 0;
  }

  get name() {
    return 'console';
  }
  get supportsInteractive() {
    return this.interactive;
  }

  registerMedia(id, { buffer, mime }) {
    this.media.set(id, { buffer, mime });
  }

  async send(to, message) {
    if (this.failNext > 0) {
      this.failNext--;
      const e = new Error('kegagalan simulasi');
      e.retryable = true;
      throw e;
    }
    const m = normalizeOutbound(message);
    const id = `console.${Date.now()}.${++this.counter}`;
    const rec = { id, to, message: m, at: Date.now() };
    if (isMediaType(m.type)) {
      await fsp.mkdir(this.outDir, { recursive: true });
      const ext = path.extname(m.path) || '';
      rec.savedPath = path.join(this.outDir, `${id}${ext}`);
      await fsp.copyFile(m.path, rec.savedPath);
      rec.size = fs.statSync(rec.savedPath).size;
    }
    this.sent.push(rec);
    this.out(`\x1b[32m[bot → ${to}]\x1b[0m ${describeOutbound(m)}${rec.savedPath ? `  (${rec.savedPath}, ${rec.size} B)` : ''}`);
    return { id };
  }

  async markReadAndType(messageId) {
    this.reads.push(messageId);
  }

  async downloadMedia(mediaId, { maxBytes = 25 * 1024 * 1024 } = {}) {
    const m = this.media.get(mediaId);
    if (!m) throw new UserError('Media tidak ditemukan atau sudah kedaluwarsa. Kirim ulang filenya.');
    if (m.buffer.length > maxBytes) throw new UserError('File terlalu besar untuk diproses bot.');
    return m;
  }

  /** Pesan teks keluar saja, untuk assertion di tes. */
  texts() {
    return this.sent.filter((s) => s.message.type === 'text').map((s) => s.message.text);
  }
  last() {
    return this.sent[this.sent.length - 1];
  }
  clear() {
    this.sent.length = 0;
  }
}
