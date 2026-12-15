const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { sleep };

/** Jeda exponential backoff dengan jitter. attempt mulai dari 1. */
export function backoffMs(attempt, baseMs = 1000, maxMs = 10 * 60 * 1000) {
  const exp = Math.min(maxMs, baseMs * 2 ** (attempt - 1));
  return Math.round(exp * (0.8 + Math.random() * 0.4));
}

/**
 * Retry dengan exponential backoff untuk error yang bisa dicoba ulang
 * (error.retryable === true, mis. HTTP 429/5xx atau jaringan putus).
 */
export async function retry(fn, { tries = 3, baseMs = 800, maxMs = 15000, onRetry } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      const retryable = err?.retryable === true || err?.name === 'TimeoutError' || err?.code === 'ECONNRESET';
      if (!retryable || attempt === tries) throw err;
      const wait = Math.max(err.retryAfterMs || 0, backoffMs(attempt, baseMs, maxMs));
      onRetry?.(err, attempt, wait);
      await sleep(wait);
    }
  }
  throw lastErr;
}

/** Circuit breaker sederhana: buka setelah N kegagalan beruntun, coba lagi setelah cooldown. */
export class CircuitBreaker {
  constructor({ name, threshold = 5, cooldownMs = 60000, now = () => Date.now() } = {}) {
    this.name = name;
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
    this.now = now;
    this.failures = 0;
    this.openedAt = 0;
    this.state = 'closed';
  }

  canRequest() {
    if (this.state === 'closed') return true;
    if (this.state === 'open' && this.now() - this.openedAt >= this.cooldownMs) {
      this.state = 'half-open';
      return true;
    }
    return this.state === 'half-open';
  }

  success() {
    this.failures = 0;
    this.state = 'closed';
  }

  failure() {
    this.failures++;
    if (this.state === 'half-open' || this.failures >= this.threshold) {
      this.state = 'open';
      this.openedAt = this.now();
    }
  }

  async exec(fn) {
    if (!this.canRequest()) {
      const e = new Error(`Layanan ${this.name} sedang bermasalah (circuit breaker terbuka)`);
      e.code = 'circuit_open';
      throw e;
    }
    try {
      const r = await fn();
      this.success();
      return r;
    } catch (err) {
      // kesalahan input pengguna tidak boleh membuka breaker
      if (err?.name !== 'UserError') this.failure();
      throw err;
    }
  }

  snapshot() {
    return { name: this.name, state: this.state, failures: this.failures };
  }
}
