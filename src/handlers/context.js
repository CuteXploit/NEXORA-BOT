import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { t } from '../utils/i18n.js';
import { fetchMedia } from './mediaHandler.js';

/**
 * Konteks yang diterima setiap command. Command tidak menyentuh adapter atau
 * antrean secara langsung; semuanya lewat helper di sini.
 */
export function buildContext(app, msg, user) {
  const destination = msg.chatId || user.number;
  const aiChatKey = msg.isGroup ? destination : 'default';
  const aiScopeId = msg.isGroup ? 0 : user.id;
  const mctx = {
    destination,
    aiChatKey,
    aiScopeId,
    app,
    env: app.env,
    msg,
    user,
    isAdmin: app.notifier.isAdmin(user.number),
    command: null,
    eff: null,
    args: [],
    rawArgs: '',
    auto: false,
    get lang() {
      return this.user.lang || 'id';
    },
    t(key, vars) {
      return t(this.user.lang || 'id', key, vars);
    },

    reply(text) {
      return app.outbox.enqueueText(destination, text, { category: 'reply', userNumber: user.number });
    },
    replyButtons(body, buttons) {
      return app.outbox.enqueue(destination, { type: 'buttons', body, buttons }, { category: 'reply', userNumber: user.number });
    },
    replyList(body, button, sections) {
      return app.outbox.enqueue(destination, { type: 'list', body, button, sections }, { category: 'reply', userNumber: user.number });
    },

    /** Kirim file dari path (disalin ke folder outbox-media agar tahan restart, lalu dihapus setelah terkirim). */
    async sendFile(type, srcPath, { mime, caption, filename } = {}) {
      await fsp.mkdir(app.paths.outboxMedia, { recursive: true });
      const dest = path.join(app.paths.outboxMedia, `${crypto.randomBytes(8).toString('hex')}${path.extname(srcPath)}`);
      await fsp.copyFile(srcPath, dest);
      return app.outbox.enqueue(destination, { type, path: dest, mime, caption, filename }, { category: 'reply', userNumber: user.number });
    },
    async sendBuffer(type, buffer, { ext, mime, caption, filename } = {}) {
      await fsp.mkdir(app.paths.outboxMedia, { recursive: true });
      const dest = path.join(app.paths.outboxMedia, `${crypto.randomBytes(8).toString('hex')}.${ext}`);
      await fsp.writeFile(dest, buffer);
      return app.outbox.enqueue(destination, { type, path: dest, mime, caption, filename: filename || `file.${ext}` }, { category: 'reply', userNumber: user.number });
    },

    getMedia(opts) {
      return fetchMedia(this, opts);
    },
    /** Teks dari pesan yang dibalas (jika tersimpan di riwayat). */
    repliedText() {
      if (!msg.replyTo) return null;
      const row = app.repos.messages.findByWaId(msg.replyTo);
      return row?.body ?? null;
    },
    /** Jumlah media: apakah pesan ini membawa media sendiri? */
    hasOwnMedia: !!msg.mediaId,
  };
  return mctx;
}
