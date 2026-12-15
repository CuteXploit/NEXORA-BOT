import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { parseBaileysMessage, unwrapContent, isIgnoredChat, isLidJid, isPnJid, jidUser } from './inbound.js';
import { createBaileysSocket } from './socket.js';

export const STATUS = Object.freeze({ DISCONNECTED: 'disconnected', CONNECTING: 'connecting', CONNECTED: 'connected' });

// Kode putus dari Baileys (DisconnectReason).
const CODE = { loggedOut: 401, replaced: 440, restartRequired: 515, timedOut: 408 };

const FIRST_QR_MS = 60_000; // QR pertama hidup 60 dtk, berikutnya 20 dtk (perilaku Baileys)
const NEXT_QR_MS = 20_000;
const QR_SAFETY_MS = 1_500; // sembunyikan QR sedikit lebih awal agar tidak pernah menampilkan yang basi

class LruSet {
  constructor(max) {
    this.max = max;
    this.set = new Set();
  }
  has(k) {
    return this.set.has(k);
  }
  add(k) {
    this.set.delete(k);
    this.set.add(k);
    if (this.set.size > this.max) this.set.delete(this.set.values().next().value);
  }
}

class LruMap {
  constructor(max) {
    this.max = max;
    this.map = new Map();
  }
  get(k) {
    return this.map.get(k);
  }
  set(k, v) {
    this.map.delete(k);
    this.map.set(k, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
}

/** Gagal menjangkau server WhatsApp (DNS/TCP/WebSocket), bukan QR yang kedaluwarsa. */
const isNetworkError = (err) => /WebSocket Error|ENOTFOUND|EAI_AGAIN|ECONN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|socket hang up|getaddrinfo/i.test(String(err?.message ?? ''));

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms).unref?.())]);

/**
 * Mengelola satu sesi WhatsApp Web (Baileys): QR pairing, status, reconnect otomatis,
 * logout, serta penyaringan pesan masuk. Tidak tahu apa pun soal logika bot; pesan yang
 * lolos disaring dikeluarkan lewat event 'message' (bentuk sama dengan parseWebhook).
 *
 * Events: 'message' (msg), 'status' (snapshot), 'connected', 'logged-out'.
 */
export class WaConnection extends EventEmitter {
  constructor({
    authDir,
    logger,
    socketFactory = createBaileysSocket,
    selfChat = true,
    maxMessageAgeMs = 10 * 60 * 1000,
    autoConnect = true,
    now = () => Date.now(),
    backoff = (n) => Math.min(60_000, 1000 * 2 ** (n - 1)) + Math.floor(Math.random() * 500),
  }) {
    super();
    this.authDir = authDir;
    this.logger = logger;
    this.socketFactory = socketFactory;
    this.selfChat = selfChat;
    this.maxMessageAgeMs = maxMessageAgeMs;
    this.autoConnect = autoConnect;
    this.now = now;
    this.backoff = backoff;

    this.status = STATUS.DISCONNECTED;
    this.wantConnected = false;
    this.sock = null;
    this.handle = null;
    this.gen = 0;
    this.opening = false;

    this.qr = null;
    this.qrDataUrl = null;
    this.qrExpiresAt = 0;
    this.qrCount = 0;
    this.qrTtl = 0;

    this.me = null; // { number, lid, name }
    this.lastError = null;
    this.attempts = 0;
    this.reconnectTimer = null;
    this.nextReconnectAt = null;

    this.activity = [];
    this.seen = new LruSet(3000);
    this.sentIds = new LruSet(3000);
    this.keys = new LruMap(1000);
    this.jids = new LruMap(5000);
  }

  // ---------- informasi ----------

  get connected() {
    return this.status === STATUS.CONNECTED && !!this.sock;
  }

  /** Apakah ada sesi tersimpan yang sudah pernah dipasangkan (tanpa membuka isinya). */
  hasSession() {
    try {
      const creds = JSON.parse(fs.readFileSync(path.join(this.authDir, 'creds.json'), 'utf8'));
      return !!creds?.me;
    } catch {
      return false;
    }
  }

  /** Status untuk dashboard. QR kedaluwarsa tidak pernah ikut dikembalikan. */
  snapshot() {
    const now = this.now();
    const qrAlive = !!this.qr && now < this.qrExpiresAt;
    let qrState = 'none';
    if (this.status === STATUS.CONNECTING && !this.nextReconnectAt) {
      if (!this.qr) qrState = 'waiting';
      else qrState = qrAlive && this.qrDataUrl ? 'active' : qrAlive ? 'waiting' : 'expired';
    }
    return {
      status: this.status,
      me: this.me ? { number: this.me.number, name: this.me.name ?? null } : null,
      qr: qrState === 'active' ? { dataUrl: this.qrDataUrl, expiresAt: this.qrExpiresAt, ttl: this.qrTtl } : null,
      qrState,
      hasSession: this.hasSession(),
      lastError: this.lastError,
      reconnect: this.nextReconnectAt ? { attempt: this.attempts, at: this.nextReconnectAt } : null,
      activity: this.activity.slice(-60),
      serverTime: now,
    };
  }

  #log(level, text) {
    this.activity.push({ at: this.now(), level, text });
    if (this.activity.length > 200) this.activity.shift();
    this.logger?.[level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info']?.({ wa: this.status }, text);
  }

  #setStatus(s) {
    if (this.status === s) return;
    this.status = s;
    this.emit('status', this.snapshot());
  }

  // ---------- siklus hidup ----------

  /** Dipanggil saat bot menyala: sambungkan otomatis hanya jika sudah ada sesi tersimpan. */
  async start() {
    if (this.autoConnect && this.hasSession()) {
      this.#log('info', 'Sesi tersimpan ditemukan, menyambungkan otomatis…');
      return this.connect();
    }
    this.#log('info', 'Belum ada sesi WhatsApp. Buka dashboard lalu klik "Hubungkan WhatsApp".');
  }

  async connect() {
    if (this.sock || this.opening) return this.snapshot();
    this.wantConnected = true;
    this.lastError = null;
    this.attempts = 0;
    this.#clearReconnect();
    this.#log('info', this.hasSession() ? 'Menyambungkan dengan sesi tersimpan…' : 'Memulai koneksi baru, menunggu QR…');
    await this.#open();
    return this.snapshot();
  }

  async #open() {
    const gen = ++this.gen;
    this.opening = true;
    this.qrCount = 0;
    this.#clearQr();
    this.#setStatus(STATUS.CONNECTING);
    let handle;
    try {
      handle = await this.socketFactory({ authDir: this.authDir, logger: this.logger });
    } catch (err) {
      this.opening = false;
      if (gen !== this.gen) return;
      this.lastError = `Gagal memulai koneksi: ${err.message}`;
      this.#log('error', this.lastError);
      this.#scheduleReconnect();
      return;
    }
    this.opening = false;
    if (gen !== this.gen) {
      // diputus saat sedang memulai
      try {
        await handle.sock?.end?.(undefined);
      } catch {
        /* diabaikan */
      }
      return;
    }
    this.handle = handle;
    this.sock = handle.sock;
    const sock = this.sock;
    sock.ev.on('connection.update', (u) => this.#onConnectionUpdate(gen, sock, u));
    sock.ev.on('messages.upsert', (e) => this.#onUpsert(gen, sock, e));
  }

  #onConnectionUpdate(gen, sock, u) {
    if (gen !== this.gen) return; // peristiwa dari socket lama
    if (u.qr) this.#setQr(u.qr);

    if (u.connection === 'connecting' && this.status !== STATUS.CONNECTED) this.#setStatus(STATUS.CONNECTING);

    if (u.connection === 'open') {
      this.attempts = 0;
      this.lastError = null;
      this.#clearQr();
      this.me = {
        number: jidUser(sock.user?.id),
        lid: jidUser(sock.user?.lid),
        name: sock.user?.name ?? sock.user?.notify ?? null,
      };
      this.#setStatus(STATUS.CONNECTED);
      this.#log('info', `Terhubung sebagai ${this.me.number || 'akun WhatsApp'}${this.me.name ? ` (${this.me.name})` : ''}.`);
      this.emit('connected', this.snapshot());
    }

    if (u.connection === 'close') {
      const err = u.lastDisconnect?.error;
      const code = err?.output?.statusCode ?? err?.statusCode ?? err?.data?.statusCode ?? null;
      this.#onClose(sock, code, err).catch((e) => this.#log('error', `Gagal menangani koneksi terputus: ${e.message}`));
    }
  }

  async #onClose(sock, code, err) {
    const paired = !!sock.authState?.creds?.me;
    this.sock = null;
    this.handle = null;
    this.#clearQr();
    this.#log('warn', `Koneksi terputus (kode ${code ?? '?'}${err?.message ? `: ${String(err.message).slice(0, 80)}` : ''}).`);

    if (code === CODE.loggedOut) {
      await this.#wipeSession();
      this.me = null;
      this.wantConnected = false;
      this.lastError = 'Perangkat dikeluarkan dari WhatsApp (sesi tidak berlaku lagi). Klik Hubungkan untuk memindai QR baru.';
      this.#setStatus(STATUS.DISCONNECTED);
      this.emit('logged-out', 'remote');
      return;
    }
    if (code === CODE.replaced) {
      this.wantConnected = false;
      this.lastError = 'Sesi dipakai di tempat lain (conflict). Koneksi tidak disambung ulang otomatis.';
      this.#setStatus(STATUS.DISCONNECTED);
      return;
    }
    if (code === CODE.restartRequired) {
      // Normal setelah QR berhasil dipindai: WhatsApp meminta koneksi dibuka ulang.
      this.#log('info', 'Pairing diterima, membuka ulang koneksi…');
      this.#scheduleReconnect({ delay: 0, count: false });
      return;
    }
    const net = isNetworkError(err);
    if (net) {
      this.lastError = 'Tidak dapat menjangkau server WhatsApp (periksa koneksi internet/DNS/firewall).';
      if (!paired && this.attempts >= 3) {
        // belum pernah terpasang dan jaringan tetap gagal: berhenti, jangan mengulang tanpa akhir
        this.wantConnected = false;
        this.#setStatus(STATUS.DISCONNECTED);
        return;
      }
    }
    if (!paired && code === CODE.timedOut && !net) {
      this.wantConnected = false;
      this.lastError = 'QR kedaluwarsa dan belum dipindai. Klik Hubungkan untuk membuat QR baru.';
      this.#setStatus(STATUS.DISCONNECTED);
      return;
    }
    if (!this.wantConnected) {
      this.#setStatus(STATUS.DISCONNECTED);
      return;
    }
    if (!net) this.lastError = `Koneksi terputus (kode ${code ?? '?'})`;
    this.#scheduleReconnect();
  }

  #scheduleReconnect({ delay, count = true } = {}) {
    if (!this.wantConnected) {
      this.#setStatus(STATUS.DISCONNECTED);
      return;
    }
    if (count) this.attempts++;
    const wait = delay ?? this.backoff(this.attempts);
    this.nextReconnectAt = wait > 0 ? this.now() + wait : null;
    this.#setStatus(STATUS.CONNECTING);
    if (wait > 0) this.#log('info', `Menyambung ulang dalam ${Math.round(wait / 1000)} dtk (percobaan ${this.attempts})…`);
    this.#clearReconnect();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.nextReconnectAt = null;
      if (this.wantConnected && !this.sock && !this.opening) this.#open();
    }, wait);
    this.reconnectTimer.unref?.();
  }

  #clearReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.nextReconnectAt = null;
  }

  async #closeSocket(sock) {
    try {
      await withTimeout(Promise.resolve(sock?.end?.(undefined)), 3000);
    } catch {
      /* diabaikan */
    }
  }

  /** Putuskan koneksi, sesi tetap tersimpan (bisa disambung lagi tanpa scan). */
  async disconnect() {
    this.wantConnected = false;
    this.#clearReconnect();
    const sock = this.sock;
    this.gen++; // abaikan peristiwa dari socket yang sedang ditutup
    this.sock = null;
    this.handle = null;
    this.#clearQr();
    await this.#closeSocket(sock);
    this.#setStatus(STATUS.DISCONNECTED);
    this.#log('info', 'Koneksi diputus. Sesi tetap tersimpan.');
    return this.snapshot();
  }

  /** Keluar dari WhatsApp (perangkat terhubung dihapus) dan hapus sesi lokal. */
  async logout() {
    this.wantConnected = false;
    this.#clearReconnect();
    const sock = this.sock;
    const wasConnected = this.status === STATUS.CONNECTED;
    this.gen++;
    this.sock = null;
    this.handle = null;
    this.#clearQr();
    if (sock && wasConnected) {
      try {
        await withTimeout(sock.logout(), 8000);
      } catch (err) {
        this.#log('warn', `Logout ke server WhatsApp gagal (${err.message}); sesi lokal tetap dihapus.`);
      }
    }
    await this.#closeSocket(sock);
    await this.#wipeSession();
    this.me = null;
    this.lastError = null;
    this.#setStatus(STATUS.DISCONNECTED);
    this.#log('info', 'Logout selesai. Sesi lokal dihapus.');
    this.emit('logged-out', 'local');
    return this.snapshot();
  }

  /** Dipakai saat bot dimatikan: tutup socket tanpa logout dan tanpa menghapus sesi. */
  async stop() {
    this.wantConnected = false;
    this.#clearReconnect();
    const sock = this.sock;
    this.gen++;
    this.sock = null;
    this.handle = null;
    await this.#closeSocket(sock);
    this.status = STATUS.DISCONNECTED;
  }

  async #wipeSession() {
    await fsp.rm(this.authDir, { recursive: true, force: true });
    await fsp.mkdir(this.authDir, { recursive: true, mode: 0o700 });
  }

  // ---------- QR ----------

  #setQr(qr) {
    this.qrCount++;
    this.qr = qr;
    this.qrDataUrl = null;
    this.qrTtl = (this.qrCount === 1 ? FIRST_QR_MS : NEXT_QR_MS) - QR_SAFETY_MS;
    this.qrExpiresAt = this.now() + this.qrTtl;
    if (this.qrCount === 1) this.#log('info', 'QR siap dipindai. Buka WhatsApp > Perangkat tertaut > Tautkan perangkat.');
    QRCode.toDataURL(qr, { margin: 2, width: 360, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (this.qr === qr) {
          this.qrDataUrl = url;
          this.emit('status', this.snapshot());
        }
      })
      .catch((err) => this.#log('error', `Gagal membuat gambar QR: ${err.message}`));
  }

  #clearQr() {
    this.qr = null;
    this.qrDataUrl = null;
    this.qrExpiresAt = 0;
  }

  // ---------- pesan masuk ----------

  #onUpsert(gen, sock, { messages, type }) {
    if (gen !== this.gen || type !== 'notify') return; // 'append' = riwayat, bukan pesan baru
    for (const m of messages ?? []) {
      this.#handleRaw(sock, m).catch((err) => this.#log('error', `Gagal memproses pesan masuk: ${err.message}`));
    }
  }

  #isSelfJid(jid) {
    const u = jidUser(jid);
    return !!u && (u === this.me?.number || u === this.me?.lid);
  }

  async #resolveNumber(sock, key) {
    const jid = key.remoteJid;
    // Dalam grup, remoteJid adalah JID grup; identitas anggota ada di participant.
    const senderJid = jid?.endsWith('@g.us') ? (key.participantAlt || key.participant) : jid;
    if (!senderJid) return '';
    if (isPnJid(senderJid)) return jidUser(senderJid);
    if (isLidJid(senderJid)) {
      if (this.me?.lid && jidUser(senderJid) === this.me.lid) return this.me.number;
      const alt = jid?.endsWith('@g.us') ? key.participantAlt : key.remoteJidAlt;
      if (isPnJid(alt)) return jidUser(alt);
      try {
        const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(senderJid);
        if (pn) return jidUser(pn);
      } catch {
        /* pakai LID apa adanya */
      }
    }
    return jidUser(senderJid);
  }

  async #handleRaw(sock, m) {
    const key = m?.key;
    if (!key?.id || !key.remoteJid || !m.message) return;
    const jid = key.remoteJid;
    if (isIgnoredChat(jid)) return;

    const dedup = `${jid}|${key.id}`;
    if (this.seen.has(dedup)) return;
    this.seen.add(dedup);

    // Pencegah balasan beruntun: pesan yang bot kirim sendiri tidak pernah diproses ulang.
    if (this.sentIds.has(key.id)) return;
    if (key.fromMe && !(this.selfChat && this.#isSelfJid(jid))) return; // hanya "Kirim pesan ke diri sendiri" yang diterima

    const ts = Number(m.messageTimestamp?.toString?.() ?? m.messageTimestamp) * 1000;
    if (this.maxMessageAgeMs && ts && this.now() - ts > this.maxMessageAgeMs) {
      this.logger?.debug?.('pesan lama diabaikan');
      return;
    }

    const isGroup = jid.endsWith('@g.us');
    const number = await this.#resolveNumber(sock, key);
    if (!number) return;
    const content = unwrapContent(m.message) ?? m.message;
    const contextInfo = content.extendedTextMessage?.contextInfo ??
      Object.values(content).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
    const mentions = Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : [];
    const botMentioned = isGroup && mentions.some((x) =>
      (this.me?.number && jidUser(x) === this.me.number) || (this.me?.lid && jidUser(x) === this.me.lid));
    const parsed = parseBaileysMessage(m, { number, chatId: jid, isGroup, botMentioned });
    if (!parsed) return;

    this.keys.set(parsed.id, key);
    this.jids.set(number, jid);
    this.emit('message', parsed);
  }

  // ---------- pesan keluar ----------

  /** @returns {Promise<string>} id pesan terkirim */
  async sendContent(to, content) {
    const sock = this.sock;
    if (!sock || this.status !== STATUS.CONNECTED) {
      const e = new Error('WhatsApp belum terhubung');
      e.retryable = true;
      throw e;
    }
    const jid = String(to).includes('@') ? String(to) : (this.jids.get(String(to)) ?? `${String(to).replace(/\D/g, '')}@s.whatsapp.net`);
    const id = this.handle?.newId?.() ?? crypto.randomBytes(16).toString('hex').toUpperCase();
    this.sentIds.add(id); // didaftarkan sebelum kirim agar gema pesan sendiri tidak diproses
    const res = await sock.sendMessage(jid, content, { messageId: id });
    return res?.key?.id ?? id;
  }

  async markReadAndType(messageId) {
    const sock = this.sock;
    const key = this.keys.get(messageId);
    if (!sock || !key || this.status !== STATUS.CONNECTED) return;
    await sock.readMessages([key]);
    if (!key.fromMe) await sock.sendPresenceUpdate('composing', key.remoteJid);
  }
}
