import fsp from 'node:fs/promises';
import { WA_LIMITS } from '../../config/constants.js';
import { inServiceWindow } from '../../database/repositories/users.js';
import { normalizeOutbound, describeOutbound, isMediaType } from '../../adapters/adapter.js';
import { backoffMs } from '../../utils/retry.js';
import { chunkText } from '../../utils/text.js';

/**
 * Antrean pesan keluar yang disimpan di SQLite (tahan restart) dengan:
 *  - aturan jendela layanan 24 jam (di luar jendela hanya template),
 *  - pembatasan kecepatan kirim,
 *  - retry exponential backoff, lalu dead-letter jika gagal terus.
 */
export class OutboxService {
  constructor({ env, repos, adapter, logger, now = () => Date.now() }) {
    this.env = env;
    this.repos = repos;
    this.adapter = adapter;
    this.logger = logger;
    this.now = now;
    this.timer = null;
    this.busy = false;
    this.alert = null; // diisi bootstrap: (key, text) => void
    this.sentCount = 0;
  }

  /**
   * Masukkan pesan ke antrean.
   * @param {string} to nomor tujuan atau JID chat (mis. grup @g.us)
   * @param {object} message pesan keluar (lihat adapters/adapter.js)
   * @param {{category?:'reply'|'initiated'|'alert', template?:{name:string,lang?:string,params:string[]}|null}} opts
   *   - reply: balasan atas pesan pengguna
   *   - initiated/alert: bot yang memulai; di luar jendela 24 jam dikirim sebagai `template`
   * @returns {number|null} id outbox
   */
  enqueue(to, message, { category = 'reply', template = null, userNumber = null } = {}) {
    let msg;
    try {
      msg = normalizeOutbound(message);
    } catch (err) {
      this.logger.error({ err: err.message }, 'pesan keluar tidak valid');
      this.repos.errors.add({ source: 'outbox', message: `pesan tidak valid: ${err.message}` });
      return null;
    }
    const user = this.repos.users.getByNumber(to);
    const open = this.adapter.enforcesServiceWindow === false || inServiceWindow(user, this.now(), WA_LIMITS.serviceWindowMs);
    let mediaPath = isMediaType(msg.type) ? msg.path : null;

    if (msg.type !== 'template' && !open) {
      if (template?.name) {
        msg = normalizeOutbound({ type: 'template', name: template.name, lang: template.lang || this.env.WA_TEMPLATE_LANG, params: template.params });
        this.#dropMedia(mediaPath);
        mediaPath = null;
      } else {
        const reason = 'di luar jendela layanan 24 jam dan tidak ada template';
        this.logger.warn({ category }, `pesan ditahan: ${reason}`);
        this.#dropMedia(mediaPath);
        return this.repos.outbox.insert({ to, category, payload: { type: 'text', text: describeOutbound(msg).slice(0, 200) }, status: 'dead', lastError: reason });
      }
    }
    const payload = { ...msg, ...(userNumber ? { _userNumber: String(userNumber) } : {}) };
    if (mediaPath) delete payload.path;
    const id = this.repos.outbox.insert({ to, category, payload, mediaPath, nextAttemptAt: this.now() });
    return id;
  }

  /** Kirim teks; otomatis dipecah jika lebih dari 4000 karakter. */
  enqueueText(to, text, opts) {
    return chunkText(String(text), 4000).map((part) => this.enqueue(to, { type: 'text', text: part }, opts));
  }

  async #dropMedia(p) {
    if (!p) return;
    await fsp.rm(p, { force: true }).catch(() => {});
  }

  start(intervalMs = 250) {
    if (this.timer) return;
    const reset = this.repos.outbox.resetSending();
    if (reset) this.logger.info({ count: reset }, 'antrean keluar dilanjutkan setelah restart');
    this.timer = setInterval(() => this.tick().catch((e) => this.logger.error({ err: e.message }, 'tick outbox gagal')), intervalMs);
    this.timer.unref?.();
  }

  async stop({ flushMs = 5000 } = {}) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const end = this.now() + flushMs;
    while (this.now() < end) {
      const s = this.repos.outbox.stats();
      if (!s.pending && !s.sending) break;
      await this.tick();
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async tick() {
    if (this.busy) return 0;
    if (this.adapter.ready === false) return 0; // adapter belum terhubung: pesan ditahan, bukan dihitung gagal
    this.busy = true;
    let done = 0;
    try {
      const perTick = Math.max(1, Math.ceil(this.env.OUTBOX_RATE_PER_SEC / 4));
      const rows = this.repos.outbox.claimDue(this.now(), perTick);
      for (const row of rows) {
        await this.#deliver(row);
        done++;
      }
    } finally {
      this.busy = false;
    }
    return done;
  }

  async #deliver(row) {
    let msg;
    try {
      msg = JSON.parse(row.payload);
      if (row.media_path) msg.path = row.media_path;
      var recordUserNumber = msg._userNumber || null;
      delete msg._userNumber;
    } catch (err) {
      this.repos.outbox.markDead(row.id, `payload rusak: ${err.message}`);
      return;
    }
    try {
      const res = await this.adapter.send(row.to_number, msg);
      this.repos.outbox.markSent(row.id, res?.id, this.now());
      this.sentCount++;
      this.#recordOut(row.to_number, msg, res?.id, recordUserNumber);
      await this.#dropMedia(row.media_path);
    } catch (err) {
      const retryable = err?.retryable !== false && !(err?.name === 'UserError');
      const exhausted = row.attempts >= this.env.OUTBOX_MAX_ATTEMPTS;
      this.logger.warn({ id: row.id, attempts: row.attempts, status: err.status, code: err.code, err: err.message }, 'pengiriman gagal');
      if (!retryable || exhausted) {
        this.repos.outbox.markDead(row.id, err.message);
        this.repos.errors.add({ source: 'outbox', message: `pesan #${row.id} masuk dead-letter: ${err.message}`, context: { category: row.category, attempts: row.attempts } });
        await this.#dropMedia(row.media_path);
        if (err.status === 401 || err.code === 190) this.alert?.('wa_token', '⚠️ Token WhatsApp ditolak Meta (kedaluwarsa/dicabut). Perbarui WA_ACCESS_TOKEN lalu restart bot.');
      } else {
        const wait = Math.max(err.retryAfterMs || 0, backoffMs(row.attempts, 2000));
        this.repos.outbox.markRetry(row.id, this.now() + wait, err.message);
      }
    }
  }

  #recordOut(to, msg, waId, userNumber = null) {
    try {
      const user = this.repos.users.getByNumber(userNumber || to);
      if (!user) return;
      this.repos.messages.add({ userId: user.id, direction: 'out', waId, type: msg.type, body: describeOutbound(msg).slice(0, 4000), now: this.now() });
    } catch {
      /* pencatatan riwayat tidak boleh menggagalkan pengiriman */
    }
  }

  /** Dipanggil saat status "failed" masuk dari webhook Meta. */
  recordDeliveryFailure(waId, errors) {
    const text = (errors || []).map((e) => `${e.code ?? '-'} ${e.title ?? ''} ${e.message ?? ''}`.trim()).join('; ') || 'gagal terkirim';
    this.repos.outbox.markFailedByWaId(waId, text);
    this.repos.errors.add({ level: 'warn', source: 'delivery', message: `status gagal Meta: ${text}`, context: { waId } });
  }

  stats() {
    return { ...this.repos.outbox.stats(), sentThisRun: this.sentCount };
  }
}
