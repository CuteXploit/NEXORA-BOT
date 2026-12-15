import { WhatsAppAdapter, normalizeOutbound } from '../adapter.js';
import { UserError } from '../../utils/errors.js';
import { WaConnection } from './connection.js';
import { toBaileysContent } from './outbound.js';
import { decodeMediaId } from './inbound.js';

async function defaultDownload({ mediaKey, directPath, url }, kind, maxBytes) {
  const B = await import('@whiskeysockets/baileys');
  const stream = await B.downloadContentFromMessage({ mediaKey, directPath, url }, kind);
  const chunks = [];
  let total = 0;
  for await (const c of stream) {
    total += c.length;
    if (total > maxBytes) throw new UserError('File terlalu besar untuk diproses bot.');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

/**
 * Adapter WhatsApp Web (Baileys, pairing lewat QR). Dari sisi bot ia hanya antarmuka
 * WhatsAppAdapter biasa; seluruh urusan koneksi ada di WaConnection.
 */
export class BaileysAdapter extends WhatsAppAdapter {
  constructor({ env, logger, authDir, connection, download = defaultDownload }) {
    super();
    this.logger = logger;
    this.download = download;
    this.connection =
      connection ??
      new WaConnection({
        authDir,
        logger,
        selfChat: env.WA_SELF_CHAT,
        maxMessageAgeMs: env.WA_MAX_MESSAGE_AGE_SEC * 1000,
        autoConnect: env.WA_AUTO_CONNECT,
      });
  }

  get name() {
    return 'baileys';
  }
  get supportsInteractive() {
    return false; // tombol/daftar interaktif tidak tersedia untuk akun WhatsApp biasa
  }
  /** Tidak ada aturan jendela 24 jam / template pada WhatsApp Web. */
  get enforcesServiceWindow() {
    return false;
  }
  /** Selama belum terhubung, antrean keluar menahan pesan (tidak dihitung gagal). */
  get ready() {
    return this.connection.connected;
  }

  on(event, fn) {
    this.connection.on(event, fn);
    return this;
  }
  start() {
    return this.connection.start();
  }
  stop() {
    return this.connection.stop();
  }

  async send(to, message) {
    const m = normalizeOutbound(message);
    const content = await toBaileysContent(m);
    const id = await this.connection.sendContent(to, content);
    return { id };
  }

  async markReadAndType(messageId) {
    await this.connection.markReadAndType(messageId);
  }

  async downloadMedia(mediaId, { maxBytes = 25 * 1024 * 1024 } = {}) {
    const d = decodeMediaId(mediaId);
    if (!d) throw new UserError('Media tidak ditemukan atau sudah kedaluwarsa. Kirim ulang filenya.');
    if (d.size && d.size > maxBytes) {
      throw new UserError(`File terlalu besar (${(d.size / 1048576).toFixed(1)} MB). Batas bot ${(maxBytes / 1048576).toFixed(0)} MB.`);
    }
    try {
      const buffer = await this.download(d, d.kind, maxBytes);
      return { buffer, mime: d.mime || 'application/octet-stream' };
    } catch (err) {
      if (err instanceof UserError) throw err;
      this.logger?.warn?.({ err: err.message }, 'unduh media WhatsApp gagal');
      throw new UserError('Media tidak bisa diunduh (kemungkinan sudah kedaluwarsa). Kirim ulang filenya.');
    }
  }

  async health() {
    const s = this.connection.snapshot();
    return { ok: s.status === 'connected', status: s.status, number: s.me?.number ?? null, name: s.me?.name ?? null };
  }
}
