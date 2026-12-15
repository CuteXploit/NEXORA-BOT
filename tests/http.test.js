import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { makeApp, cleanup, flush, texts, USER, ADMIN, BASE_ENV } from './helpers.js';
import { createServer } from '../src/server.js';
import { textPayload, mediaPayload, statusPayload, signed } from './fixtures/payloads.js';
import { loadEnv } from '../src/config/env.js';
import { CloudApiAdapter } from '../src/adapters/cloudApi.js';
import { createLogger } from '../src/utils/logger.js';
import { pngImage } from './fixtures/media.js';

const SECRET = BASE_ENV.WA_APP_SECRET;

describe('webhook HTTP (server sungguhan, tanda tangan HMAC)', () => {
  let app, server, base;
  beforeAll(async () => {
    app = await makeApp();
    app.cooldowns.take = () => 0;
    server = await new Promise((r) => {
      const s = createServer(app).listen(0, '127.0.0.1', () => r(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => {
    await new Promise((r) => server.close(r));
    cleanup(app);
  });

  const post = (payload, { secret = SECRET, headers = {}, raw } = {}) => {
    const s = signed(payload, secret);
    return fetch(`${base}/webhook`, { method: 'POST', headers: { ...s.headers, ...headers }, body: raw ?? s.raw });
  };
  const settle = async () => {
    await new Promise((r) => setTimeout(r, 60));
    await app.inbound.drain(3000);
    await flush(app);
  };

  it('GET verifikasi: token benar → echo challenge', async () => {
    const r = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=${BASE_ENV.WA_VERIFY_TOKEN}&hub.challenge=12345`);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('12345');
  });

  it('GET verifikasi: token salah / mode salah / tanpa challenge → 403', async () => {
    for (const q of ['hub.mode=subscribe&hub.verify_token=salah&hub.challenge=1', 'hub.mode=lain&hub.verify_token=' + BASE_ENV.WA_VERIFY_TOKEN + '&hub.challenge=1', 'hub.mode=subscribe&hub.verify_token=' + BASE_ENV.WA_VERIFY_TOKEN]) {
      expect((await fetch(`${base}/webhook?${q}`)).status).toBe(403);
    }
  });

  it('POST bertanda tangan benar → 200 dan bot membalas', async () => {
    app.adapter.clear();
    const r = await post(textPayload(USER, '.calc 6*7'));
    expect(r.status).toBe(200);
    await settle();
    expect(texts(app).join(' ')).toMatch(/= \*42\*/);
  });

  it('POST tanda tangan salah / kosong / dimodifikasi → 401 dan tidak diproses', async () => {
    app.adapter.clear();
    const before = app.stats.rejectedSignatures;
    expect((await post(textPayload(USER, '.calc 1+1'), { secret: 'salah' })).status).toBe(401);
    const s = signed(textPayload(USER, '.calc 2+2'), SECRET);
    expect((await fetch(`${base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: s.raw })).status).toBe(401);
    expect((await fetch(`${base}/webhook`, { method: 'POST', headers: s.headers, body: s.raw.replace('2+2', '9+9') })).status).toBe(401);
    await settle();
    expect(texts(app)).toHaveLength(0);
    expect(app.stats.rejectedSignatures).toBe(before + 3);
  });

  it('pesan yang sama dikirim ulang oleh Meta hanya diproses sekali', async () => {
    app.adapter.clear();
    const p = textPayload(USER, '.calc 100+1', { id: 'wamid.DUPLIKAT-1' });
    expect((await post(p)).status).toBe(200);
    expect((await post(p)).status).toBe(200);
    expect((await post(p)).status).toBe(200);
    await settle();
    expect(texts(app).filter((t) => /= \*101\*/.test(t))).toHaveLength(1);
    expect(app.inbound.stats().duplicates).toBeGreaterThanOrEqual(2);
  });

  it('JSON rusak → 4xx, bot tetap hidup; payload kosong/aneh tidak crash', async () => {
    const bad = '{"entry": [';
    const r = await fetch(`${base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: bad });
    expect([400, 401]).toContain(r.status);
    for (const p of [{}, { object: 'x' }, { entry: [{ changes: [{ value: { messages: [{ type: 'text' }] } }] }] }]) {
      const rr = await post(p);
      expect(rr.status).toBe(200);
    }
    await settle();
    const ok = await post(textPayload(USER, '.ping'));
    expect(ok.status).toBe(200);
  });

  it('status "failed" dari Meta tercatat sebagai kegagalan pengiriman', async () => {
    app.adapter.clear();
    await post(textPayload(USER, '.ping'));
    await settle();
    const row = app.db.prepare("SELECT * FROM outbox WHERE status = 'sent' ORDER BY id DESC LIMIT 1").get();
    expect(row).toBeTruthy();
    app.db.prepare('UPDATE outbox SET wa_message_id = ? WHERE id = ?').run('wamid.GAGAL-1', row.id);
    const r = await post(statusPayload('wamid.GAGAL-1', 'failed', [{ code: 131047, title: 'Re-engagement message' }]));
    expect(r.status).toBe(200);
    await new Promise((x) => setTimeout(x, 60));
    const errs = app.db.prepare('SELECT message FROM error_logs').all();
    expect(errs.some((e) => /131047/.test(e.message))).toBe(true);
  });

  it('/health dan /metrics butuh token admin', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(401);
    expect((await fetch(`${base}/health`, { headers: { authorization: 'Bearer salah' } })).status).toBe(401);
    const ok = await fetch(`${base}/health`, { headers: { authorization: `Bearer ${BASE_ENV.ADMIN_API_TOKEN}` } });
    expect(ok.status).toBe(200);
    const j = await ok.json();
    expect(j.status).toBe('ok');
    expect(JSON.stringify(j)).not.toMatch(new RegExp(BASE_ENV.WA_APP_SECRET));
    const m = await fetch(`${base}/metrics`, { headers: { 'x-admin-token': BASE_ENV.ADMIN_API_TOKEN } });
    expect(await m.text()).toMatch(/bot_uptime_seconds/);
  });

  it('header keamanan helmet aktif dan rute lain 404', async () => {
    const r = await fetch(`${base}/`);
    expect(r.status).toBe(404);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('x-powered-by')).toBeNull();
  });

  it('gambar masuk lewat webhook → .sticker menghasilkan stiker', async () => {
    app.adapter.clear();
    app.adapter.registerMedia('MEDIA-HTTP-1', { buffer: await pngImage(500, 500), mime: 'image/png' });
    await post(mediaPayload('image', USER, 'MEDIA-HTTP-1', { caption: '.sticker', mime: 'image/png' }));
    await settle();
    expect(app.adapter.sent.some((s) => s.message.type === 'sticker')).toBe(true);
  });
});

describe('webhook tanpa WA_APP_SECRET', () => {
  it('menolak semua POST dengan 503 (tidak pernah menerima tanpa verifikasi)', async () => {
    const app = await makeApp({ env: { WA_APP_SECRET: '' } });
    const server = await new Promise((r) => {
      const s = createServer(app).listen(0, '127.0.0.1', () => r(s));
    });
    const r = await fetch(`http://127.0.0.1:${server.address().port}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(r.status).toBe(503);
    await new Promise((x) => server.close(x));
    cleanup(app);
  });
});

describe('CloudApiAdapter terhadap Graph API palsu (kontrak permintaan; BUKAN uji Meta asli)', () => {
  const env = loadEnv({ ...BASE_ENV, ADAPTER: 'cloud', WA_PHONE_NUMBER_ID: '555', WA_ACCESS_TOKEN: 'tok-akses-rahasia', GRAPH_API_VERSION: 'v25.0' }, { loadDotenv: false });
  const logger = createLogger({ level: 'silent', toConsole: false, dir: fs.mkdtempSync(path.join(os.tmpdir(), 'wabot-log-')), secrets: env.SECRETS });
  const make = (handler) => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      const call = { url, method: init.method, headers: init.headers, body: init.body instanceof FormData ? init.body : init.body ? JSON.parse(init.body) : null };
      calls.push(call);
      const r = await handler(call, calls.length);
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { 'content-type': 'application/json', ...(r.headers || {}) } });
    };
    return { adapter: new CloudApiAdapter({ env, logger, fetchImpl }), calls };
  };

  it('teks: URL, header Bearer, dan bentuk body sesuai dokumentasi', async () => {
    const { adapter, calls } = make(() => ({ body: { messages: [{ id: 'wamid.OK' }] } }));
    const res = await adapter.send('628111', { type: 'text', text: 'halo' });
    expect(res.id).toBe('wamid.OK');
    expect(calls[0].url).toBe('https://graph.facebook.com/v25.0/555/messages');
    expect(calls[0].headers.Authorization).toBe('Bearer tok-akses-rahasia');
    expect(calls[0].body).toMatchObject({ messaging_product: 'whatsapp', to: '628111', type: 'text', text: { body: 'halo' } });
  });

  it('tombol dipotong ke 3 dan daftar >10 baris ditolak', async () => {
    const { adapter, calls } = make(() => ({ body: { messages: [{ id: 'x' }] } }));
    await adapter.send('1', { type: 'buttons', body: 'pilih', buttons: [1, 2, 3, 4].map((i) => ({ id: `b${i}`, title: `T${i}` })) });
    expect(calls[0].body.interactive.action.buttons).toHaveLength(3);
    await expect(
      adapter.send('1', { type: 'list', body: 'pilih', button: 'Buka', sections: [{ title: 'S', rows: Array.from({ length: 11 }, (_, i) => ({ id: `r${i}`, title: `R${i}` })) }] }),
    ).rejects.toThrow(/10 baris/);
    await adapter.send('1', { type: 'list', body: 'pilih', button: 'Buka', sections: [{ title: 'S', rows: Array.from({ length: 10 }, (_, i) => ({ id: `r${i}`, title: `R${i}` })) }] });
    expect(calls[1].body.interactive.type).toBe('list');
  });

  it('template mengirim name, language, dan parameter body', async () => {
    const { adapter, calls } = make(() => ({ body: { messages: [{ id: 't1' }] } }));
    await adapter.send('628111', { type: 'template', name: 'bot_reminder', lang: 'id', params: ['minum obat'] });
    expect(calls[0].body.template).toMatchObject({ name: 'bot_reminder', language: { code: 'id' } });
    expect(JSON.stringify(calls[0].body.template.components)).toContain('minum obat');
  });

  it('media: unggah dulu lalu kirim dengan id media', async () => {
    const f = path.join(os.tmpdir(), `wabot-up-${Date.now()}.png`);
    fs.writeFileSync(f, await pngImage(50, 50));
    const { adapter, calls } = make((c) => (c.url.endsWith('/media') ? { body: { id: 'MEDIA42' } } : { body: { messages: [{ id: 'm1' }] } }));
    await adapter.send('628111', { type: 'image', path: f, mime: 'image/png', caption: 'cap' });
    expect(calls[0].url).toBe('https://graph.facebook.com/v25.0/555/media');
    expect(calls[0].body).toBeInstanceOf(FormData);
    expect(calls[1].body).toMatchObject({ type: 'image', image: { id: 'MEDIA42', caption: 'cap' } });
    fs.rmSync(f);
  });

  it('indikator mengetik: status read + typing_indicator', async () => {
    const { adapter, calls } = make(() => ({ body: { success: true } }));
    await adapter.markReadAndType('wamid.IN1');
    expect(calls[0].body).toMatchObject({ messaging_product: 'whatsapp', status: 'read', message_id: 'wamid.IN1', typing_indicator: { type: 'text' } });
  });

  it('klasifikasi error: 131047 fatal, 130429 retryable, 190 fatal, 500 retryable, jaringan retryable', async () => {
    const cases = [
      [{ status: 400, body: { error: { code: 131047, message: 'Re-engagement' } } }, false],
      [{ status: 429, body: { error: { code: 130429, message: 'rate' } } }, true],
      [{ status: 401, body: { error: { code: 190, message: 'token' } } }, false],
      [{ status: 500, body: { error: { code: 2, message: 'internal' } } }, true],
    ];
    for (const [resp, retryable] of cases) {
      const { adapter } = make(() => resp);
      const err = await adapter.send('1', { type: 'text', text: 'x' }).catch((e) => e);
      expect(err.retryable, JSON.stringify(resp)).toBe(retryable);
    }
    const net = new CloudApiAdapter({ env, logger, fetchImpl: async () => { throw new Error('ECONNRESET'); } });
    expect((await net.send('1', { type: 'text', text: 'x' }).catch((e) => e)).retryable).toBe(true);
  });

  it('token tidak pernah muncul di pesan error', async () => {
    const { adapter } = make(() => ({ status: 401, body: { error: { code: 190, message: 'Invalid OAuth access token' } } }));
    const err = await adapter.send('1', { type: 'text', text: 'x' }).catch((e) => e);
    expect(err.message).not.toContain('tok-akses-rahasia');
  });

  it('unduh media dua langkah (metadata → URL → biner) dengan header otorisasi', async () => {
    const png = await pngImage(20, 20);
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, auth: init.headers?.Authorization });
      if (url.endsWith('/MID9')) return new Response(JSON.stringify({ url: 'https://lookaside.example/file', mime_type: 'image/png', file_size: png.length }), { status: 200 });
      return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } });
    };
    const adapter = new CloudApiAdapter({ env, logger, fetchImpl });
    const m = await adapter.downloadMedia('MID9');
    expect(Buffer.compare(m.buffer, png)).toBe(0);
    expect(calls[0].url).toBe('https://graph.facebook.com/v25.0/MID9');
    expect(calls[1].url).toBe('https://lookaside.example/file');
    expect(calls[1].auth).toBe('Bearer tok-akses-rahasia');
  });

  it('unduh media menolak file melebihi batas ukuran', async () => {
    const fetchImpl = async (url) => (url.endsWith('/BIG') ? new Response(JSON.stringify({ url: 'https://x/y', mime_type: 'video/mp4', file_size: 999999999 }), { status: 200 }) : new Response('x'));
    const adapter = new CloudApiAdapter({ env, logger, fetchImpl });
    await expect(adapter.downloadMedia('BIG', { maxBytes: 1024 })).rejects.toThrow();
  });
});

describe('admin dan alur lengkap lewat HTTP: perintah admin hanya dari nomor admin', () => {
  it('nomor non-admin yang mengirim .ban lewat webhook ditolak', async () => {
    const app = await makeApp();
    app.cooldowns.take = () => 0;
    const server = await new Promise((r) => {
      const s = createServer(app).listen(0, '127.0.0.1', () => r(s));
    });
    const s = signed(textPayload(USER, `.ban ${ADMIN}`), SECRET);
    await fetch(`http://127.0.0.1:${server.address().port}/webhook`, { method: 'POST', headers: s.headers, body: s.raw });
    await new Promise((r) => setTimeout(r, 80));
    await app.inbound.drain(2000);
    await flush(app);
    expect(app.repos.users.getByNumber(ADMIN)?.banned ?? 0).toBe(0);
    await new Promise((x) => server.close(x));
    cleanup(app);
  });
});
