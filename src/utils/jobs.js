import { UserError } from './errors.js';

/** Pembatas pekerjaan berat (FFmpeg/Sharp) agar maksimal N berjalan bersamaan. */
export class JobLimiter {
  constructor(max = 2, { maxQueue = 20 } = {}) {
    this.max = max;
    this.maxQueue = maxQueue;
    this.running = 0;
    this.waiting = [];
  }

  get stats() {
    return { running: this.running, waiting: this.waiting.length, max: this.max };
  }

  async run(fn) {
    if (this.running >= this.max) {
      if (this.waiting.length >= this.maxQueue) {
        throw new UserError('Bot sedang sibuk memproses banyak file. Coba lagi sebentar lagi.', { code: 'busy' });
      }
      await new Promise((resolve) => this.waiting.push(resolve));
    }
    this.running++;
    try {
      return await fn();
    } finally {
      this.running--;
      const next = this.waiting.shift();
      if (next) next();
    }
  }
}
