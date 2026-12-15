import { dayKey } from '../../utils/time.js';
import { FEATURE_DEFAULT_LIMITS } from '../../config/constants.js';
import { UserError } from '../../utils/errors.js';

/**
 * Kuota:
 *  - per pengguna per fitur per hari (bisa diubah admin lewat .setlimit),
 *  - per provider (AI/TTS/STT): hitung pemakaian, peringatan admin di 80%, berhenti di 100%.
 */
export class QuotaService {
  constructor({ env, repos, notifier, logger }) {
    this.env = env;
    this.repos = repos;
    this.notifier = notifier;
    this.logger = logger;
  }

  today() {
    return dayKey(Date.now(), this.env.BOT_TZ);
  }

  /** Batas harian per pengguna untuk sebuah fitur (0 = tanpa batas). */
  userLimit(feature) {
    const cfg = this.repos.commandConfig.get(feature);
    if (cfg?.daily_limit != null) return cfg.daily_limit;
    if (feature === 'ai') return this.env.AI_USER_DAILY_QUOTA;
    return FEATURE_DEFAULT_LIMITS[feature] ?? 0;
  }

  userUsage(userId, feature) {
    return this.repos.usage.userCount(this.today(), feature, userId);
  }

  /** @returns {{ok:boolean, used:number, limit:number}} */
  checkUser(userId, feature) {
    const limit = this.userLimit(feature);
    const used = this.userUsage(userId, feature);
    return { ok: limit === 0 || used < limit, used, limit };
  }

  consumeUser(userId, feature) {
    this.repos.usage.hit(this.today(), feature, userId);
  }

  providerLimit(provider) {
    return { ai: this.env.AI_GLOBAL_DAILY_LIMIT, tts: this.env.TTS_DAILY_LIMIT, stt: this.env.STT_DAILY_LIMIT }[provider] ?? 0;
  }

  /** Lempar UserError sopan jika kuota provider hari ini habis. */
  assertProvider(provider) {
    const limit = this.providerLimit(provider);
    if (!limit) return;
    const used = this.repos.apiUsage.get(this.today(), provider).requests;
    if (used >= limit) {
      throw new UserError(`Kuota harian layanan ${provider.toUpperCase()} bot sudah habis. Fitur lain tetap berjalan; coba lagi besok.`, { code: 'provider_quota' });
    }
  }

  recordProvider(provider, { tokensIn = 0, tokensOut = 0, error = false } = {}) {
    const day = this.today();
    this.repos.apiUsage.record(day, provider, { requests: error ? 0 : 1, tokensIn, tokensOut, errors: error ? 1 : 0 });
    const limit = this.providerLimit(provider);
    if (!limit) return;
    const used = this.repos.apiUsage.get(day, provider).requests;
    const flag = `quota_warn:${provider}:${day}`;
    if (used >= limit * 0.8 && !this.repos.settings.getBool(flag)) {
      this.repos.settings.setBool(flag, true);
      this.notifier?.notify(null, `Kuota ${provider.toUpperCase()} hari ini sudah ${used}/${limit} (≥80%). Fitur dihentikan otomatis saat habis.`);
    }
  }

  snapshot() {
    const day = this.today();
    return ['ai', 'tts', 'stt'].map((p) => ({ provider: p, limit: this.providerLimit(p), ...this.repos.apiUsage.get(day, p) }));
  }
}
