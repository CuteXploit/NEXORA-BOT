import { UserError, HttpError } from '../../utils/errors.js';
import { retry } from '../../utils/retry.js';

/** Kurs mata uang dari API yang bisa dikonfigurasi (CURRENCY_API_URL, "{base}" diganti kode mata uang). */
export class CurrencyService {
  constructor({ env, fetchImpl = globalThis.fetch, now = () => Date.now() }) {
    this.env = env;
    this.fetch = fetchImpl;
    this.now = now;
    this.cache = new Map(); // base -> {at, rates}
  }

  async rates(base) {
    const hit = this.cache.get(base);
    if (hit && this.now() - hit.at < 6 * 3600 * 1000) return hit.rates;
    const url = this.env.CURRENCY_API_URL.replace('{base}', encodeURIComponent(base));
    const data = await retry(async () => {
      let res;
      try {
        res = await this.fetch(url, { signal: AbortSignal.timeout(10000) });
      } catch (err) {
        throw new HttpError(err.message, { retryable: true });
      }
      if (!res.ok) throw new HttpError(`HTTP ${res.status}`, { status: res.status, retryable: res.status >= 500 || res.status === 429 });
      return res.json();
    }, { tries: 3, baseMs: 500 });
    const rates = data?.rates ?? data?.conversion_rates;
    if (!rates || typeof rates !== 'object') throw new UserError('Kurs mata uang tidak tersedia dari penyedia saat ini.');
    this.cache.set(base, { at: this.now(), rates });
    return rates;
  }

  async convert(amount, from, to) {
    const f = from.toUpperCase();
    const t = to.toUpperCase();
    let rates;
    try {
      rates = await this.rates(f);
    } catch (err) {
      if (err.name === 'UserError') throw err;
      throw new UserError('Gagal mengambil kurs mata uang. Coba lagi nanti.');
    }
    const r = rates[t];
    if (typeof r !== 'number') throw new UserError(`Mata uang ${f} atau ${t} tidak dikenal.`);
    return { value: amount * r, rate: r };
  }
}
