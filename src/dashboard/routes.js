import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { safeEqual } from '../webhook/verifySignature.js';
import { maskNumber } from '../utils/phone.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const COOKIE = 'wa_dash';
const SESSION_MS = 12 * 60 * 60 * 1000;

function readCookie(req, name) {
  for (const part of (req.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

/**
 * Dashboard admin: halaman statis + API JSON kecil.
 *  - Login memakai ADMIN_API_TOKEN (sama dengan /health); sesi = cookie acak HttpOnly + SameSite=Strict.
 *  - API untuk skrip tetap bisa memakai header "Authorization: Bearer <ADMIN_API_TOKEN>".
 *  - Aksi yang mengubah sesuatu (POST) wajib memakai header X-Requested-With sebagai lapisan CSRF tambahan.
 *  - Kredensial sesi WhatsApp dan string QR mentah tidak pernah dikirim; hanya gambar QR yang masih aktif.
 */
export function createDashboardRouter(app) {
  const { env, logger } = app;
  const router = express.Router();
  const sessions = new Map(); // sid -> expiresAt

  const prune = () => {
    const now = Date.now();
    for (const [k, v] of sessions) if (v <= now) sessions.delete(k);
  };
  const hasSession = (req) => {
    const sid = readCookie(req, COOKIE);
    const exp = sid && sessions.get(sid);
    return !!exp && exp > Date.now();
  };
  const hasBearer = (req) => {
    const m = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
    return !!m && safeEqual(m[1], env.ADMIN_API_TOKEN);
  };

  const auth = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (hasSession(req) || hasBearer(req)) return next();
    return res.status(401).json({ error: 'unauthorized' });
  };
  const csrf = (req, res, next) => {
    if (req.get('x-requested-with') !== 'dashboard' || !req.is('application/json')) return res.status(400).json({ error: 'bad_request' });
    return next();
  };
  const loginLimiter = rateLimit({ windowMs: 60_000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'too_many_attempts' } });
  const apiLimiter = rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false });
  const json = express.json({ limit: '4kb' });

  router.get('/dashboard', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
  router.get('/dashboard/assets/:file', (req, res) => {
    const f = req.params.file;
    if (!['app.js', 'app.css'].includes(f)) return res.sendStatus(404);
    return res.sendFile(path.join(PUBLIC_DIR, f));
  });

  router.post('/dashboard/api/login', loginLimiter, json, csrf, (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (!safeEqual(token, env.ADMIN_API_TOKEN)) {
      logger.warn('login dashboard ditolak');
      return res.status(401).json({ error: 'invalid_token' });
    }
    prune();
    const sid = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, Date.now() + SESSION_MS);
    res.cookie(COOKIE, sid, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/dashboard', maxAge: SESSION_MS });
    logger.info('login dashboard berhasil');
    return res.json({ ok: true });
  });

  router.post('/dashboard/api/signout', json, csrf, (req, res) => {
    sessions.delete(readCookie(req, COOKIE));
    res.clearCookie(COOKIE, { path: '/dashboard' });
    res.json({ ok: true });
  });

  router.get('/dashboard/api/state', apiLimiter, auth, (_req, res) => {
    const base = {
      bot: env.BOT_NAME,
      adapter: app.adapter.name,
      supported: !!app.wa,
      uptimeSec: Math.round(process.uptime()),
      messages: app.repos.messages.recent(40).map((r) => ({
        id: r.id,
        direction: r.direction,
        type: r.type,
        who: r.name ? `${r.name} (${maskNumber(r.number)})` : maskNumber(r.number),
        text: r.body ? String(r.body).slice(0, 240) : '',
        at: r.created_at,
      })),
      counts: { users: app.repos.users.count(), messages: app.repos.messages.countAll() },
    };
    if (!app.wa) return res.json({ ...base, status: 'disconnected', qrState: 'none', qr: null, me: null, activity: [], serverTime: Date.now() });
    return res.json({ ...base, ...app.wa.snapshot() });
  });

  const action = (name, fn) =>
    router.post(`/dashboard/api/${name}`, apiLimiter, auth, json, csrf, async (_req, res) => {
      if (!app.wa) return res.status(409).json({ error: 'adapter_not_baileys', message: 'ADAPTER bukan baileys. Ubah ADAPTER=baileys di .env lalu restart.' });
      try {
        logger.info({ action: name }, 'aksi dashboard');
        return res.json({ ok: true, ...(await fn(app.wa)) });
      } catch (err) {
        logger.error({ err: err.message, action: name }, 'aksi dashboard gagal');
        return res.status(500).json({ error: 'failed', message: err.message });
      }
    });
  action('connect', (wa) => wa.connect());
  action('disconnect', (wa) => wa.disconnect());
  action('logout', (wa) => wa.logout());

  return router;
}
