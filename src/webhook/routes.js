import express from 'express';
import { verifySignature, safeEqual } from './verifySignature.js';
import { parseWebhook } from './parse.js';

/**
 * Satu endpoint /webhook: GET untuk verifikasi Meta, POST untuk pesan masuk.
 * POST dibalas 200 secepat mungkin; pemrosesan dilanjutkan di antrean.
 */
export function createWebhookRouter({ env, logger, onMessage, onStatus, stats }) {
  const router = express.Router();

  router.get('/webhook', (req, res) => {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (mode === 'subscribe' && env.WA_VERIFY_TOKEN && safeEqual(token, env.WA_VERIFY_TOKEN) && challenge) {
      logger.info('verifikasi webhook Meta berhasil');
      return res.status(200).type('text/plain').send(String(challenge));
    }
    logger.warn('verifikasi webhook ditolak (token salah)');
    return res.sendStatus(403);
  });

  router.post(
    '/webhook',
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf; // dipakai untuk HMAC; harus byte asli
      },
    }),
    (req, res) => {
      if (!env.WA_APP_SECRET) {
        logger.error('WA_APP_SECRET belum diisi; webhook ditolak');
        return res.sendStatus(503);
      }
      if (!verifySignature(req.rawBody, req.get('x-hub-signature-256'), env.WA_APP_SECRET)) {
        stats.rejectedSignatures++;
        logger.warn('webhook ditolak: tanda tangan tidak valid atau tidak ada');
        return res.sendStatus(401);
      }
      // Balas 200 dulu agar Meta tidak mengirim ulang, lalu proses.
      res.sendStatus(200);
      stats.webhooksReceived++;
      try {
        const { messages, statuses } = parseWebhook(req.body);
        for (const s of statuses) setImmediate(() => onStatus(s));
        for (const m of messages) setImmediate(() => onMessage(m));
      } catch (err) {
        logger.error({ err: err.message }, 'gagal mengurai payload webhook');
      }
    },
  );

  // Body bukan JSON valid: tetap 400 (Meta tidak pernah mengirim ini).
  // eslint-disable-next-line no-unused-vars
  router.use((err, _req, res, _next) => {
    logger.warn({ err: err.message }, 'permintaan webhook cacat');
    res.sendStatus(err.status || 400);
  });

  return router;
}
