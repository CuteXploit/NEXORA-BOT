import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createWebhookRouter } from './webhook/routes.js';
import { safeEqual } from './webhook/verifySignature.js';
import { createDashboardRouter } from './dashboard/routes.js';

export function healthSnapshot(app) {
  const mem = process.memoryUsage();
  const outbox = app.repos.outbox.stats();
  return {
    status: 'ok',
    bot: app.env.BOT_NAME,
    adapter: app.adapter.name,
    uptimeSec: Math.round(process.uptime()),
    memory: { rssMB: Math.round(mem.rss / 1048576), heapUsedMB: Math.round(mem.heapUsed / 1048576) },
    outbox,
    inbound: app.inbound.stats(),
    jobs: app.jobs.stats,
    ai: app.ai.status(),
    maintenance: app.repos.settings.getBool('maintenance', false),
    time: new Date().toISOString(),
  };
}

export function createServer(app) {
  const { env, logger } = app;
  const server = express();
  server.disable('x-powered-by');
  server.set('trust proxy', 1); // di belakang Cloudflare Tunnel / Nginx
  server.use(helmet());

  const tokenAuth = (req, res, next) => {
    const bearer = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const token = bearer || req.get('x-admin-token') || '';
    if (!safeEqual(token, env.ADMIN_API_TOKEN)) return res.sendStatus(401);
    return next();
  };
  const limiter = rateLimit({ windowMs: 60000, limit: 60, standardHeaders: true, legacyHeaders: false });

  server.get('/health', limiter, tokenAuth, (_req, res) => res.json(healthSnapshot(app)));

  server.get('/metrics', limiter, tokenAuth, (_req, res) => {
    const h = healthSnapshot(app);
    const lines = [
      '# HELP bot_uptime_seconds Waktu hidup proses',
      '# TYPE bot_uptime_seconds gauge',
      `bot_uptime_seconds ${h.uptimeSec}`,
      `bot_memory_rss_bytes ${h.memory.rssMB * 1048576}`,
      `bot_outbox_pending ${h.outbox.pending}`,
      `bot_outbox_dead ${h.outbox.dead}`,
      `bot_inbound_processed_total ${h.inbound.processed}`,
      `bot_inbound_duplicates_total ${h.inbound.duplicates}`,
      `bot_inbound_failed_total ${h.inbound.failed}`,
      `bot_webhook_rejected_signatures_total ${app.stats.rejectedSignatures}`,
      `bot_users_total ${app.repos.users.count()}`,
    ];
    res.type('text/plain').send(lines.join('\n') + '\n');
  });

  server.use(createDashboardRouter(app));

  server.use(
    createWebhookRouter({
      env,
      logger,
      stats: app.stats,
      onMessage: (m) => app.inbound.accept(m),
      onStatus: (s) => {
        if (s.status === 'failed') app.outbox.recordDeliveryFailure(s.id, s.errors);
      },
    }),
  );

  server.use((_req, res) => res.sendStatus(404));
  return server;
}

export function listen(app) {
  return new Promise((resolve, reject) => {
    // WhatsApp Web tidak butuh webhook publik: dashboard hanya dibuka di komputer ini kecuali HOST diubah.
    const host = app.env.HOST || (app.adapter.name === 'baileys' ? '127.0.0.1' : undefined);
    const onListening = () => {
      app.server = server;
      app.logger.info({ port: app.env.PORT, host: host ?? 'semua antarmuka' }, 'server HTTP berjalan');
      resolve(server);
    };
    const server = host ? createServer(app).listen(app.env.PORT, host, onListening) : createServer(app).listen(app.env.PORT, onListening);
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        reject(new Error(`Port ${app.env.PORT} sudah dipakai proses lain. Ubah PORT di .env atau hentikan proses itu (lsof -i :${app.env.PORT}).`));
      } else reject(err);
    });
  });
}
