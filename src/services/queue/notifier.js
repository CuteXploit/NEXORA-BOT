import { maskNumber } from '../../utils/phone.js';

/** Notifikasi ke admin lewat WhatsApp, dengan pembatasan agar tidak membanjiri. */
export class AdminNotifier {
  constructor({ env, repos, outbox, logger, throttleMs = 30 * 60 * 1000 }) {
    this.env = env;
    this.repos = repos;
    this.outbox = outbox;
    this.logger = logger;
    this.throttleMs = throttleMs;
    this.last = new Map();
  }

  adminNumbers() {
    return [...new Set([...this.env.ADMIN_NUMBERS, ...this.repos.admins.list()])];
  }

  isAdmin(number) {
    return this.env.ADMIN_NUMBERS.includes(String(number)) || this.repos.admins.has(number);
  }

  /**
   * @param {string} key  kunci pembatas (pesan dengan key sama dikirim maks 1x per throttleMs)
   * @param {string} text
   */
  notify(key, text, { throttleMs = this.throttleMs } = {}) {
    const now = Date.now();
    if (key && now - (this.last.get(key) ?? 0) < throttleMs) return 0;
    if (key) this.last.set(key, now);
    const template = this.env.WA_TEMPLATE_ALERT
      ? { name: this.env.WA_TEMPLATE_ALERT, lang: this.env.WA_TEMPLATE_LANG, params: [text.slice(0, 500)] }
      : null;
    let n = 0;
    for (const num of this.adminNumbers()) {
      this.repos.users.ensure(num);
      this.outbox.enqueue(num, { type: 'text', text: `🔔 ${text}` }, { category: 'alert', template });
      n++;
    }
    this.logger.warn({ key, admins: n, preview: text.slice(0, 80) }, 'notifikasi admin dikirim');
    return n;
  }

  describeAdmin(n) {
    return maskNumber(n);
  }
}
