import { describe, it, expect, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { createApp, startServices, stopServices } from '../src/bootstrap.js';
import { createServer } from '../src/server.js';
import { createLogger } from '../src/utils/logger.js';
import { BaileysAdapter } from '../src/adapters/baileys/index.js';
import { WaConnection } from '../src/adapters/baileys/connection.js';
import { parseBaileysMessage, decodeMediaId, encodeMediaId, isIgnoredChat } from '../src/adapters/baileys/inbound.js';
import { toBaileysContent } from '../src/adapters/baileys/outbound.js';
import { BASE_ENV } from './helpers.js';

const sleep = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await sleep(20);
  }
  return false;
};
const OWN = '6281000000001';
const OWN_LID = '99999999';
const FRIEND = '6282222222222';
const silent = { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } };

class FakeSock {
  constructor() {
    this.ev = new EventEmitter();
    this.user = { id: `${OWN}:7@s.whatsapp.net`, lid: `${OWN_LID}:7@lid`, name: 'Pemilik' };
    this.authState = { creds: { me: null } };
    this.sent = [];
    this.reads = [];
    this.presence = [];
    this.ended = false;
    this.loggedOut = false;
    this.signalRepository = { lidMapping: { getPNForLID: async (jid) => (jid.startsWith('555') ? `${FRIEND}@s.whatsapp.net` : null) } };
  }
  async sendMessage(jid, content, opts) {
    this.sent.push({ jid, content, opts });
    return { key: { id: opts?.messageId, remoteJid: jid, fromMe: true } };
  }
  async readMessages(keys) { this.reads.push(...keys); }
  async sendPresenceUpdate(t, jid) { this.presence.push([t, jid]); }
  async logout() { this.loggedOut = true; }
  async end() { this.ended = true; }
  update(u) { this.ev.emit('connection.update', u); }
  open() { this.authState.creds.me = { id: this.user.id }; this.update({ connection: 'open' }); }
  close(code, msg = 'closed') { this.update({ connection: 'close', lastDisconnect: { error: Object.assign(new Error(msg), { output: { statusCode: code } }) } }); }
  upsert(messages, type = 'notify') { this.ev.emit('messages.upsert', { messages, type }); }
}

function factory() {
  let n = 0;
  const f = async () => {
    const sock = new FakeSock();
    f.socks.push(sock);
    return { sock, newId: () => `BOT${++n}` };
  };
  f.socks = [];
  f.last = () => f.socks.at(-1);
  return f;
}

let tmpDirs = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-baileys-'));
  tmpDirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});

const text = (id, jid, body, extra = {}) => ({
  key: { id, remoteJid: jid, fromMe: false },
  message: { conversation: body },
  messageTimestamp: Math.floor(Date.now() / 1000),
  pushName: 'Budi',
  ...extra,
});
const friendJid = `${FRIEND}@s.whatsapp.net`;

function makeConn(opts = {}) {
  const authDir = path.join(tmp(), 'auth');
  fs.mkdirSync(authDir, { recursive: true });
  const f = opts.factory ?? factory();
  const conn = new WaConnection({ authDir, logger: silent, socketFactory: f, backoff: () => 5, ...opts });
  return { conn, f, authDir };
}

describe('parseBaileysMessage', () => {
  const base = { messageTimestamp: 1700000000, pushName: 'Budi' };
  it('teks biasa dan teks dengan balasan', () => {
    const a = parseBaileysMessage({ ...base, key: { id: 'A1' }, message: { conversation: '.ping' } }, { number: FRIEND });
    expect(a).toMatchObject({ id: 'A1', from: FRIEND, type: 'text', text: '.ping', name: 'Budi', timestamp: 1700000000000 });
    const b = parseBaileysMessage({ ...base, key: { id: 'A2' }, message: { extendedTextMessage: { text: '.calc 1+1', contextInfo: { stanzaId: 'QUOTED' } } } }, { number: FRIEND });
    expect(b).toMatchObject({ type: 'text', text: '.calc 1+1', replyTo: 'QUOTED' });
  });
  it('memisahkan nomor pengirim dari JID grup dan menyimpan tujuan balasan', () => {
    const group = '120363000000@g.us';
    const m = parseBaileysMessage({ ...base, key: { id: 'GR1', remoteJid: group }, message: { conversation: '.ping' } }, { number: FRIEND, chatId: group, isGroup: true, botMentioned: true });
    expect(m).toMatchObject({ from: FRIEND, chatId: group, isGroup: true, botMentioned: true, text: '.ping' });
    expect(isIgnoredChat(group)).toBe(false);
    expect(isIgnoredChat('status@broadcast')).toBe(true);
  });
  it('media: caption dibaca dan mediaId bisa didekode (tanpa menyimpan apa pun di memori)', () => {
    const key = Buffer.from('k'.repeat(32));
    const m = parseBaileysMessage(
      { ...base, key: { id: 'M1' }, message: { imageMessage: { caption: '.sticker', mimetype: 'image/jpeg', url: 'https://mmg.whatsapp.net/x', directPath: '/v/x', mediaKey: key, fileLength: 1234 } } },
      { number: FRIEND },
    );
    expect(m).toMatchObject({ type: 'image', text: '.sticker', caption: '.sticker', mime: 'image/jpeg' });
    const d = decodeMediaId(m.mediaId);
    expect(d).toMatchObject({ kind: 'image', url: 'https://mmg.whatsapp.net/x', directPath: '/v/x', size: 1234 });
    expect(Buffer.compare(d.mediaKey, key)).toBe(0);
  });
  it('pesan suara (ptt) ditandai voice; dokumen membawa nama berkas', () => {
    const v = parseBaileysMessage({ ...base, key: { id: 'V1' }, message: { audioMessage: { ptt: true, mimetype: 'audio/ogg; codecs=opus', url: 'u', mediaKey: Buffer.from('a') } } }, { number: FRIEND });
    expect(v).toMatchObject({ type: 'audio', voice: true });
    const d = parseBaileysMessage({ ...base, key: { id: 'D1' }, message: { documentMessage: { fileName: 'a.pdf', mimetype: 'application/pdf', url: 'u', mediaKey: Buffer.from('a') } } }, { number: FRIEND });
    expect(d).toMatchObject({ type: 'document', filename: 'a.pdf' });
  });
  it('pembungkus pesan sementara dibuka; balasan tombol cmd: diubah menjadi perintah', () => {
    const e = parseBaileysMessage({ ...base, key: { id: 'E1' }, message: { ephemeralMessage: { message: { conversation: 'halo' } } } }, { number: FRIEND });
    expect(e.text).toBe('halo');
    const b = parseBaileysMessage({ ...base, key: { id: 'B1' }, message: { buttonsResponseMessage: { selectedButtonId: 'cmd:.menu' } } }, { number: FRIEND });
    expect(b).toMatchObject({ type: 'text', text: '.menu', interactive: true });
  });
  it('tipe tidak didukung → other; tanpa isi/nomor → null', () => {
    expect(parseBaileysMessage({ ...base, key: { id: 'X' }, message: { locationMessage: {} } }, { number: FRIEND })).toMatchObject({ type: 'other', rawType: 'locationMessage' });
    expect(parseBaileysMessage({ ...base, key: { id: 'X' } }, { number: FRIEND })).toBeNull();
    expect(parseBaileysMessage({ ...base, key: { id: 'X' }, message: { conversation: 'a' } }, { number: '' })).toBeNull();
  });
  it('decodeMediaId menolak id asing/rusak', () => {
    expect(decodeMediaId('wamid.ABC')).toBeNull();
    expect(decodeMediaId('wa1.@@@')).toBeNull();
    expect(decodeMediaId(encodeMediaId('image', { url: 'u', mediaKey: Buffer.from('k') }))).not.toBeNull();
  });
});

describe('toBaileysContent', () => {
  it('teks, tombol/daftar/template diturunkan menjadi teks', async () => {
    expect(await toBaileysContent({ type: 'text', text: 'hai' })).toEqual({ text: 'hai' });
    expect((await toBaileysContent({ type: 'buttons', body: 'Pilih', buttons: [{ id: 'a', title: 'Satu' }] })).text).toContain('• Satu');
    expect((await toBaileysContent({ type: 'list', body: 'Menu', button: 'x', sections: [{ title: 't', rows: [{ id: '1', title: 'AI', description: 'chat' }] }] })).text).toContain('• AI — chat');
    expect(await toBaileysContent({ type: 'template', name: 'n', lang: 'id', params: ['isi pengingat'] })).toEqual({ text: 'isi pengingat' });
  });
  it('media dibaca dari berkas; ogg/opus dikirim sebagai pesan suara', async () => {
    const f = path.join(tmp(), 'a.ogg');
    fs.writeFileSync(f, Buffer.from('OggS-data'));
    const a = await toBaileysContent({ type: 'audio', path: f, mime: 'audio/ogg; codecs=opus' });
    expect(a).toMatchObject({ ptt: true });
    expect(Buffer.isBuffer(a.audio)).toBe(true);
    expect(await toBaileysContent({ type: 'audio', path: f, mime: 'audio/mpeg' })).toMatchObject({ ptt: false });
    expect(await toBaileysContent({ type: 'document', path: f, mime: 'application/pdf', filename: 'x.pdf' })).toMatchObject({ fileName: 'x.pdf' });
    expect(Object.keys(await toBaileysContent({ type: 'sticker', path: f }))).toEqual(['sticker']);
  });
});

describe('WaConnection — QR, status, reconnect, logout', () => {
  it('QR asli dari socket ditampilkan sebagai gambar, kedaluwarsa tidak pernah dianggap aktif', async () => {
    let t = 1_000_000;
    const { conn, f } = makeConn({ now: () => t });
    expect(conn.snapshot().status).toBe('disconnected');
    await conn.connect();
    expect(conn.snapshot()).toMatchObject({ status: 'connecting', qrState: 'waiting', qr: null });

    f.last().update({ qr: 'QR-STRING-1' });
    await waitFor(() => conn.snapshot().qrState === 'active');
    const s1 = conn.snapshot();
    expect(s1.qrState).toBe('active');
    expect(s1.qr.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(JSON.stringify(s1)).not.toContain('QR-STRING-1'); // string QR mentah tidak ikut keluar

    t += 59_000; // QR pertama hidup 60 dtk
    expect(conn.snapshot().qrState).toBe('expired');
    expect(conn.snapshot().qr).toBeNull();

    f.last().update({ qr: 'QR-STRING-2' }); // Baileys memperbarui QR
    await waitFor(() => conn.snapshot().qrState === 'active');
    expect(conn.snapshot().qrState).toBe('active');
    t += 19_000; // QR berikutnya hanya 20 dtk
    expect(conn.snapshot().qr).toBeNull();
  });

  it('pairing berhasil: 515 → buka ulang socket → open → Connected + nomor', async () => {
    const { conn, f } = makeConn();
    await conn.connect();
    f.last().update({ qr: 'Q' });
    f.last().authState.creds.me = { id: 'x' }; // pairing diterima
    f.last().close(515, 'restart required');
    await sleep(30);
    expect(f.socks.length).toBe(2);
    f.last().open();
    const s = conn.snapshot();
    expect(s).toMatchObject({ status: 'connected', qr: null, qrState: 'none', me: { number: OWN, name: 'Pemilik' } });
  });

  it('QR tidak dipindai (timeout) → berhenti, tidak mengulang tanpa akhir', async () => {
    const { conn, f } = makeConn();
    await conn.connect();
    f.last().close(408, 'QR refs attempts ended');
    await sleep(30);
    expect(f.socks.length).toBe(1);
    expect(conn.snapshot()).toMatchObject({ status: 'disconnected' });
    expect(conn.snapshot().lastError).toMatch(/QR kedaluwarsa/);
  });

  it('jaringan/DNS gagal: pesan jujur (bukan "QR kedaluwarsa"), dicoba beberapa kali lalu berhenti', async () => {
    const { conn, f } = makeConn();
    await conn.connect();
    for (let i = 0; i < 4; i++) {
      await waitFor(() => f.socks.length === i + 1);
      f.last().close(408, 'WebSocket Error (getaddrinfo ENOTFOUND web.whatsapp.com)');
      await sleep(30);
    }
    expect(f.socks.length).toBe(4);
    const s = conn.snapshot();
    expect(s.status).toBe('disconnected');
    expect(s.lastError).toMatch(/Tidak dapat menjangkau server WhatsApp/);
    expect(s.lastError).not.toMatch(/QR/);
  });

  it('jaringan putus saat sesi sudah terpasang → terus mencoba menyambung (tidak menyerah)', async () => {
    const { conn, f } = makeConn();
    await conn.connect();
    f.last().open();
    for (let i = 0; i < 5; i++) {
      await waitFor(() => f.socks.length === i + 1);
      f.last().authState.creds.me = { id: 'x' }; // sesi sudah terpasang (creds di disk)
      f.last().close(408, 'WebSocket Error (ECONNRESET)');
      await sleep(30);
    }
    expect(f.socks.length).toBeGreaterThanOrEqual(5);
    expect(conn.snapshot().status).toBe('connecting');
  });

  it('koneksi terputus saat sudah terhubung → reconnect otomatis', async () => {
    const { conn, f } = makeConn();
    await conn.connect();
    f.last().open();
    f.last().close(428, 'connection closed');
    expect(conn.snapshot()).toMatchObject({ status: 'connecting', reconnect: expect.any(Object) });
    await sleep(40);
    expect(f.socks.length).toBe(2);
    f.last().open();
    expect(conn.snapshot()).toMatchObject({ status: 'connected', reconnect: null });
  });

  it('logged out dari HP (401) → sesi lokal dihapus, tidak reconnect', async () => {
    const { conn, f, authDir } = makeConn();
    fs.writeFileSync(path.join(authDir, 'creds.json'), JSON.stringify({ me: { id: 'x' } }));
    expect(conn.hasSession()).toBe(true);
    let loggedOut = 0;
    conn.on('logged-out', () => loggedOut++);
    await conn.connect();
    f.last().open();
    f.last().close(401, 'logged out');
    await sleep(40);
    expect(f.socks.length).toBe(1);
    expect(conn.snapshot()).toMatchObject({ status: 'disconnected', me: null, hasSession: false });
    expect(fs.existsSync(path.join(authDir, 'creds.json'))).toBe(false);
    expect(loggedOut).toBe(1);
  });

  it('conflict/replaced (440) → tidak reconnect otomatis', async () => {
    const { conn, f } = makeConn();
    await conn.connect();
    f.last().open();
    f.last().close(440, 'conflict');
    await sleep(30);
    expect(f.socks.length).toBe(1);
    expect(conn.snapshot().status).toBe('disconnected');
  });

  it('Putuskan Koneksi: sesi dipertahankan, peristiwa socket lama diabaikan, tidak reconnect', async () => {
    const { conn, f, authDir } = makeConn();
    fs.writeFileSync(path.join(authDir, 'creds.json'), JSON.stringify({ me: { id: 'x' } }));
    await conn.connect();
    const s = f.last();
    s.open();
    await conn.disconnect();
    expect(s.ended).toBe(true);
    expect(s.loggedOut).toBe(false);
    s.close(428); // gema penutupan dari socket lama
    await sleep(30);
    expect(f.socks.length).toBe(1);
    expect(conn.snapshot()).toMatchObject({ status: 'disconnected', hasSession: true });
  });

  it('Logout: logout ke server + hapus sesi lokal; Hubungkan lagi membuat socket baru', async () => {
    const { conn, f, authDir } = makeConn();
    fs.writeFileSync(path.join(authDir, 'creds.json'), JSON.stringify({ me: { id: 'x' } }));
    await conn.connect();
    const s = f.last();
    s.open();
    await conn.logout();
    expect(s.loggedOut).toBe(true);
    expect(fs.readdirSync(authDir)).toEqual([]);
    expect(conn.snapshot()).toMatchObject({ status: 'disconnected', me: null, hasSession: false });
    await conn.connect();
    expect(f.socks.length).toBe(2);
    expect(conn.snapshot().status).toBe('connecting');
  });

  it('start(): otomatis tersambung hanya jika sesi tersimpan sudah ada', async () => {
    const a = makeConn();
    await a.conn.start();
    expect(a.f.socks.length).toBe(0);
    const b = makeConn();
    fs.writeFileSync(path.join(b.authDir, 'creds.json'), JSON.stringify({ me: { id: 'x' } }));
    await b.conn.start();
    expect(b.f.socks.length).toBe(1);
  });

  it('connect() berulang tidak membuat socket ganda', async () => {
    const { conn, f } = makeConn();
    await Promise.all([conn.connect(), conn.connect(), conn.connect()]);
    expect(f.socks.length).toBe(1);
  });

  it('pabrik socket gagal → error tercatat dan dicoba lagi', async () => {
    let calls = 0;
    const { conn } = makeConn({
      factory: async () => {
        if (++calls === 1) throw new Error('jaringan mati');
        return { sock: new FakeSock() };
      },
    });
    await conn.connect();
    expect(conn.snapshot().lastError).toMatch(/jaringan mati/);
    await sleep(40);
    expect(calls).toBe(2);
  });
});

describe('WaConnection — penyaringan pesan masuk', () => {
  async function ready() {
    const ctx = makeConn();
    await ctx.conn.connect();
    ctx.sock = ctx.f.last();
    ctx.sock.open();
    ctx.got = [];
    ctx.conn.on('message', (m) => ctx.got.push(m));
    return ctx;
  }

  it('pesan dari kontak diteruskan dengan nomor, nama, dan id', async () => {
    const c = await ready();
    c.sock.upsert([text('W1', friendJid, '.ping')]);
    await sleep();
    expect(c.got).toHaveLength(1);
    expect(c.got[0]).toMatchObject({ id: 'W1', from: FRIEND, text: '.ping', name: 'Budi', type: 'text' });
  });

  it('pesan duplikat (id sama) hanya diteruskan sekali', async () => {
    const c = await ready();
    c.sock.upsert([text('D1', friendJid, 'a')]);
    c.sock.upsert([text('D1', friendJid, 'a')]);
    await sleep();
    expect(c.got).toHaveLength(1);
  });

  it('pesan dari akun sendiri di chat lain diabaikan; "chat diri sendiri" diterima', async () => {
    const c = await ready();
    c.sock.upsert([text('F1', friendJid, 'dikirim dari HP ke teman', { key: { id: 'F1', remoteJid: friendJid, fromMe: true } })]);
    const selfJid = `${OWN}@s.whatsapp.net`;
    c.sock.upsert([text('S1', selfJid, '.menu', { key: { id: 'S1', remoteJid: selfJid, fromMe: true } })]);
    await sleep();
    expect(c.got.map((m) => m.id)).toEqual(['S1']);
    expect(c.got[0].from).toBe(OWN);
  });

  it('chat diri sendiri lewat LID dikenali sebagai nomor sendiri', async () => {
    const c = await ready();
    const lid = `${OWN_LID}@lid`;
    c.sock.upsert([text('S2', lid, 'tes', { key: { id: 'S2', remoteJid: lid, fromMe: true } })]);
    await sleep();
    expect(c.got[0]?.from).toBe(OWN);
  });

  it('WA_SELF_CHAT=false menolak chat diri sendiri', async () => {
    const ctx = makeConn({ selfChat: false });
    await ctx.conn.connect();
    ctx.f.last().open();
    const got = [];
    ctx.conn.on('message', (m) => got.push(m));
    const selfJid = `${OWN}@s.whatsapp.net`;
    ctx.f.last().upsert([text('S3', selfJid, 'x', { key: { id: 'S3', remoteJid: selfJid, fromMe: true } })]);
    await sleep();
    expect(got).toHaveLength(0);
  });

  it('gema pesan yang dikirim bot sendiri tidak diproses (anti-loop), bahkan di chat diri sendiri', async () => {
    const c = await ready();
    const selfJid = `${OWN}@s.whatsapp.net`;
    await c.conn.sendContent(OWN, { text: 'balasan bot' });
    const sentId = c.sock.sent[0].opts.messageId;
    c.sock.upsert([text(sentId, selfJid, 'balasan bot', { key: { id: sentId, remoteJid: selfJid, fromMe: true } })]);
    await sleep();
    expect(c.got).toHaveLength(0);
  });

  it('grup diterima dengan nomor anggota terpisah dari tujuan grup', async () => {
    const c = await ready();
    const group = '120363000000@g.us';
    c.sock.upsert([text('G1', group, '@6281000000001 jelaskan AI', { key: { id: 'G1', remoteJid: group, participant: friendJid, fromMe: false }, message: { extendedTextMessage: { text: '@6281000000001 jelaskan AI', contextInfo: { mentionedJid: [`${OWN}@s.whatsapp.net`] } } } })]);
    await sleep();
    expect(c.got).toHaveLength(1);
    expect(c.got[0]).toMatchObject({ from: FRIEND, chatId: group, isGroup: true, botMentioned: true });
    await c.conn.sendContent(c.got[0].chatId, { text: 'pong' });
    expect(c.sock.sent[0].jid).toBe(group);
  });

  it('status, siaran, riwayat (append), dan pesan lama diabaikan', async () => {
    const c = await ready();
    c.sock.upsert([text('G2', 'status@broadcast', 'x'), text('G3', '1203@newsletter', 'x')]);
    c.sock.upsert([text('H1', friendJid, 'riwayat')], 'append');
    c.sock.upsert([text('O1', friendJid, 'lama', { messageTimestamp: Math.floor(Date.now() / 1000) - 3600 })]);
    await sleep();
    expect(c.got).toHaveLength(0);
  });

  it('pengirim berformat LID di-resolve ke nomor telepon (remoteJidAlt, lalu pemetaan LID)', async () => {
    const c = await ready();
    c.sock.upsert([text('L1', '123456@lid', 'a', { key: { id: 'L1', remoteJid: '123456@lid', remoteJidAlt: friendJid, fromMe: false } })]);
    c.sock.upsert([text('L2', '5551234@lid', 'b')]);
    c.sock.upsert([text('L3', '777@lid', 'c')]); // tak bisa di-resolve: pakai angka LID
    await sleep(30);
    expect(c.got.map((m) => m.from)).toEqual([FRIEND, FRIEND, '777']);
  });

  it('balasan dikirim ke JID asal (LID) bila pengirim memakai LID', async () => {
    const c = await ready();
    c.sock.upsert([text('L9', '5551234@lid', 'a')]);
    await sleep();
    await c.conn.sendContent(FRIEND, { text: 'ok' });
    expect(c.sock.sent[0].jid).toBe('5551234@lid');
    await c.conn.sendContent('6289999999999', { text: 'ke nomor baru' });
    expect(c.sock.sent[1].jid).toBe('6289999999999@s.whatsapp.net');
  });

  it('markReadAndType: tandai terbaca + mengetik', async () => {
    const c = await ready();
    c.sock.upsert([text('R1', friendJid, '.ping')]);
    await sleep();
    await c.conn.markReadAndType('R1');
    expect(c.sock.reads[0]).toMatchObject({ id: 'R1', remoteJid: friendJid });
    expect(c.sock.presence).toEqual([['composing', friendJid]]);
  });

  it('kirim saat belum terhubung → error yang bisa diulang', async () => {
    const { conn } = makeConn();
    await expect(conn.sendContent(FRIEND, { text: 'x' })).rejects.toMatchObject({ retryable: true });
  });
});

// ---------- integrasi penuh dengan bot yang sudah ada ----------

async function makeWaApp(envExtra = {}) {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  const env = loadEnv({ ...BASE_ENV, ADAPTER: 'baileys', WA_AUTO_CONNECT: 'false', ...envExtra }, { loadDotenv: false });
  const logger = createLogger({ level: 'silent', toConsole: false, dir: path.join(root, 'logs'), secrets: env.SECRETS });
  const f = factory();
  const authDir = path.join(root, 'data', 'wa-session');
  const connection = new WaConnection({ authDir, logger, socketFactory: f, backoff: () => 5, maxMessageAgeMs: env.WA_MAX_MESSAGE_AGE_SEC * 1000 });
  const adapter = new BaileysAdapter({ env, logger, authDir, connection, download: async () => Buffer.from('MEDIA') });
  const app = await createApp({ env, adapter, logger, dbPath: ':memory:', root, tempDir: path.join(root, 'temp') });
  app.cooldowns.take = () => 0;
  startServices(app, { schedulers: false });
  app.outbox.start(10);
  app.f = f;
  app.root = root;
  return app;
}
async function closeApp(app) {
  await stopServices(app, { drainMs: 500 });
  try { app.logger.closeFiles?.(); app.db.close(); } catch { /* sudah tertutup */ }
}
const sentTexts = (app) => app.f.socks.flatMap((s) => s.sent).map((x) => x.content.text).filter(Boolean);

describe('integrasi: WhatsApp Web → sistem bot yang sudah ada', () => {
  it('pesan masuk lewat Baileys diproses command bot dan balasan dikirim lewat socket', async () => {
    const app = await makeWaApp();
    try {
      await app.wa.connect();
      const sock = app.f.last();
      sock.open();
      sock.upsert([text('E2E1', friendJid, '.ping')]);
      expect(await waitFor(() => sentTexts(app).some((t) => /Pong/.test(t)))).toBe(true);
      expect(sock.sent[0].jid).toBe(friendJid);
      // dicatat di database (log pesan masuk & keluar)
      const rows = app.repos.messages.recent(10);
      expect(new Set(rows.map((r) => r.direction))).toEqual(new Set(['in', 'out']));
      // fitur lain tetap jalan: kalkulator
      sock.upsert([text('E2E2', friendJid, '.calc (2+3)*4')]);
      expect(await waitFor(() => sentTexts(app).some((t) => /= \*20\*/.test(t)))).toBe(true);
    } finally { await closeApp(app); }
  });

  it('pesan duplikat dari WhatsApp hanya diproses sekali', async () => {
    const app = await makeWaApp();
    try {
      await app.wa.connect();
      const sock = app.f.last();
      sock.open();
      for (let i = 0; i < 3; i++) sock.upsert([text('DUP1', friendJid, '.calc 7*7')]);
      await waitFor(() => sentTexts(app).some((t) => /= \*49\*/.test(t)));
      await sleep(150);
      expect(sentTexts(app).filter((t) => /= \*49\*/.test(t))).toHaveLength(1);
    } finally { await closeApp(app); }
  });

  it('chat diri sendiri: bot membalas tanpa memicu loop (hanya satu balasan per pesan)', async () => {
    const app = await makeWaApp();
    try {
      await app.wa.connect();
      const sock = app.f.last();
      sock.open();
      const selfJid = `${OWN}@s.whatsapp.net`;
      sock.upsert([text('SELF1', selfJid, '.calc 3*3', { key: { id: 'SELF1', remoteJid: selfJid, fromMe: true } })]);
      await waitFor(() => sentTexts(app).some((t) => /= \*9\*/.test(t)));
      // gema pesan keluar kembali sebagai fromMe di chat yang sama
      for (const s of sock.sent) sock.upsert([{ key: { id: s.opts.messageId, remoteJid: selfJid, fromMe: true }, message: s.content.text ? { conversation: s.content.text } : { imageMessage: {} }, messageTimestamp: Math.floor(Date.now() / 1000) }]);
      await sleep(200);
      expect(sentTexts(app).filter((t) => /= \*9\*/.test(t))).toHaveLength(1);
      expect(sock.sent.length).toBeLessThanOrEqual(3); // sambutan + hasil; tidak bertambah
    } finally { await closeApp(app); }
  });

  it('antrean keluar menahan pesan saat terputus dan mengirimnya setelah tersambung (tanpa dead-letter)', async () => {
    const app = await makeWaApp();
    try {
      app.repos.users.ensure(FRIEND);
      app.outbox.enqueueText(FRIEND, 'pesan tertahan');
      await sleep(150);
      expect(app.repos.outbox.stats()).toMatchObject({ pending: 1 });
      await app.wa.connect();
      app.f.last().open();
      expect(await waitFor(() => sentTexts(app).includes('pesan tertahan'))).toBe(true);
      expect(app.repos.outbox.stats().dead ?? 0).toBe(0);
    } finally { await closeApp(app); }
  });

  it('pesan yang dimulai bot di luar 24 jam (pengingat) tetap terkirim sebagai teks, bukan template', async () => {
    const app = await makeWaApp();
    try {
      await app.wa.connect();
      app.f.last().open();
      app.repos.users.ensure(FRIEND); // belum pernah chat → di luar jendela
      app.outbox.enqueue(FRIEND, { type: 'text', text: '⏰ Pengingat: minum obat' }, { category: 'initiated', template: { name: 'bot_reminder', lang: 'id', params: ['minum obat'] } });
      expect(await waitFor(() => sentTexts(app).some((t) => /Pengingat: minum obat/.test(t)))).toBe(true);
    } finally { await closeApp(app); }
  });

  it('nomor admin tetap mengikuti ADMIN_NUMBERS (perintah admin ditolak untuk non-admin)', async () => {
    const app = await makeWaApp();
    try {
      await app.wa.connect();
      const sock = app.f.last();
      sock.open();
      sock.upsert([text('ADM1', friendJid, '.stats')]);
      expect(await waitFor(() => sentTexts(app).some((t) => /admin/i.test(t)))).toBe(true);
      const adminJid = `${BASE_ENV.ADMIN_NUMBERS}@s.whatsapp.net`;
      sock.upsert([text('ADM2', adminJid, '.stats', { pushName: 'Admin' })]);
      expect(await waitFor(() => sock.sent.some((s) => s.jid === adminJid && !/hanya admin/i.test(s.content.text ?? '')))).toBe(true);
    } finally { await closeApp(app); }
  });

  it('unduh media: deskriptor dari pesan masuk dipakai adapter (bertahan setelah restart)', async () => {
    const app = await makeWaApp();
    try {
      const id = encodeMediaId('image', { url: 'https://mmg.whatsapp.net/x', mediaKey: Buffer.from('k'), mimetype: 'image/png', fileLength: 5 });
      const r = await app.adapter.downloadMedia(id, { maxBytes: 1000 });
      expect(r.buffer.toString()).toBe('MEDIA');
      expect(r.mime).toBe('image/png');
      await expect(app.adapter.downloadMedia('wamid.lama')).rejects.toThrow(/kedaluwarsa/);
      const big = encodeMediaId('video', { url: 'u', mediaKey: Buffer.from('k'), fileLength: 50_000_000 });
      await expect(app.adapter.downloadMedia(big, { maxBytes: 1_000_000 })).rejects.toThrow(/terlalu besar/);
    } finally { await closeApp(app); }
  });
});

// ---------- dashboard ----------

describe('dashboard admin', () => {
  async function withServer(fn) {
    const app = await makeWaApp();
    const server = await new Promise((r) => { const s = createServer(app).listen(0, '127.0.0.1', () => r(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    try { await fn({ app, base }); } finally {
      await new Promise((r) => server.close(r));
      await closeApp(app);
    }
  }
  const TOKEN = BASE_ENV.ADMIN_API_TOKEN;
  const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'dashboard' };
  const login = async (base, token = TOKEN) => {
    const r = await fetch(`${base}/dashboard/api/login`, { method: 'POST', headers: H, body: JSON.stringify({ token }) });
    return { r, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  };

  it('halaman statis tersedia dengan CSP ketat; API butuh autentikasi', async () => {
    await withServer(async ({ base }) => {
      const page = await fetch(`${base}/dashboard`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('Dashboard WhatsApp');
      expect(page.headers.get('content-security-policy')).toMatch(/script-src 'self'/);
      expect((await fetch(`${base}/dashboard/assets/app.js`)).status).toBe(200);
      expect((await fetch(`${base}/dashboard/assets/..%2F..%2F..%2F.env`)).status).toBe(404);
      for (const p of ['/state']) expect((await fetch(`${base}/dashboard/api${p}`)).status).toBe(401);
      for (const p of ['connect', 'disconnect', 'logout']) {
        expect((await fetch(`${base}/dashboard/api/${p}`, { method: 'POST', headers: H })).status).toBe(401);
      }
    });
  });

  it('login: token salah ditolak; tanpa header CSRF ditolak; benar → cookie HttpOnly SameSite=Strict', async () => {
    await withServer(async ({ base }) => {
      expect((await login(base, 'salah-salah-salah')).r.status).toBe(401);
      const noCsrf = await fetch(`${base}/dashboard/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: TOKEN }) });
      expect(noCsrf.status).toBe(400);
      const { r, cookie } = await login(base);
      expect(r.status).toBe(200);
      const sc = r.headers.get('set-cookie');
      expect(sc).toMatch(/HttpOnly/i);
      expect(sc).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/^wa_dash=[0-9a-f]{64}$/);
    });
  });

  it('percobaan login dibatasi (rate limit)', async () => {
    await withServer(async ({ base }) => {
      const codes = [];
      for (let i = 0; i < 12; i++) codes.push((await login(base, 'salah-salah-salah')).r.status);
      expect(codes).toContain(429);
    });
  });

  it('alur lengkap: Hubungkan → QR muncul → scan → Connected → Putuskan → Hubungkan → Logout', async () => {
    await withServer(async ({ app, base }) => {
      const { cookie } = await login(base);
      const get = async () => (await fetch(`${base}/dashboard/api/state`, { headers: { cookie } })).json();
      const post = (name, headers = H) => fetch(`${base}/dashboard/api/${name}`, { method: 'POST', headers: { ...headers, cookie }, body: '{}' });

      let s = await get();
      expect(s).toMatchObject({ adapter: 'baileys', supported: true, status: 'disconnected', qr: null });

      expect((await post('connect', { 'Content-Type': 'application/json' })).status).toBe(400); // tanpa header CSRF
      expect((await post('connect')).status).toBe(200);
      const sock = app.f.last();
      sock.update({ qr: 'RAW-QR-SECRET-STRING' });
      await waitFor(() => app.wa.snapshot().qrState === 'active');
      const raw = JSON.stringify(await get());
      s = JSON.parse(raw);
      expect(s).toMatchObject({ status: 'connecting', qrState: 'active' });
      expect(s.qr.dataUrl).toMatch(/^data:image\/png;base64,/);
      expect(raw).not.toContain('RAW-QR-SECRET-STRING');

      sock.authState.creds.me = { id: 'x' };
      sock.open();
      s = await get();
      expect(s).toMatchObject({ status: 'connected', qr: null, me: { number: OWN } });

      // pesan masuk muncul di log dashboard dengan nomor disamarkan
      sock.upsert([text('DASH1', friendJid, '.ping')]);
      await waitFor(() => sock.sent.length > 0);
      await sleep(100);
      s = await get();
      expect(s.messages.some((m) => m.direction === 'in' && m.text === '.ping')).toBe(true);
      expect(s.messages.some((m) => m.direction === 'out')).toBe(true);
      expect(JSON.stringify(s.messages)).not.toContain(FRIEND);

      expect((await post('disconnect')).status).toBe(200);
      expect((await get()).status).toBe('disconnected');
      expect((await post('connect')).status).toBe(200);
      const sock2 = app.f.last();
      expect(sock2).not.toBe(sock);
      sock2.open();
      expect((await post('logout')).status).toBe(200);
      expect(sock2.loggedOut).toBe(true);
      s = await get();
      expect(s).toMatchObject({ status: 'disconnected', me: null, hasSession: false });
      expect(s.activity.some((a) => /Logout selesai/.test(a.text))).toBe(true);
    });
  });

  it('keluar dari dashboard mencabut sesi; Bearer ADMIN_API_TOKEN tetap berlaku untuk skrip', async () => {
    await withServer(async ({ base }) => {
      const { cookie } = await login(base);
      expect((await fetch(`${base}/dashboard/api/signout`, { method: 'POST', headers: { ...H, cookie } })).status).toBe(200);
      expect((await fetch(`${base}/dashboard/api/state`, { headers: { cookie } })).status).toBe(401);
      expect((await fetch(`${base}/dashboard/api/state`, { headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(200);
      expect((await fetch(`${base}/dashboard/api/state`, { headers: { authorization: 'Bearer salah-salah-salah' } })).status).toBe(401);
    });
  });

  it('file sesi/auth tidak bisa diakses lewat web', async () => {
    await withServer(async ({ app, base }) => {
      fs.mkdirSync(app.wa.authDir, { recursive: true });
      fs.writeFileSync(path.join(app.wa.authDir, 'creds.json'), '{"secret":"x"}');
      for (const p of ['/data/wa-session/creds.json', '/wa-session/creds.json', '/dashboard/assets/creds.json', '/creds.json']) {
        const r = await fetch(`${base}${p}`);
        expect(r.status).toBe(404);
        expect(await r.text()).not.toContain('secret');
      }
    });
  });
});
