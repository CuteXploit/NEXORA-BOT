import { JobLimiter } from '../../utils/jobs.js';

/**
 * Antrean pesan masuk: deduplikasi berdasarkan ID pesan (Meta mengirim ulang webhook
 * jika telat dibalas), urutan terjaga per pengguna, paralel antar pengguna.
 */
export class InboundProcessor {
  constructor({ repos, logger, handle, maxConcurrent = 8 }) {
    this.repos = repos;
    this.logger = logger;
    this.handle = handle;
    this.limiter = new JobLimiter(maxConcurrent, { maxQueue: 5000 });
    this.chains = new Map();
    this.inflight = 0;
    this.accepting = true;
    this.duplicates = 0;
    this.processed = 0;
    this.failed = 0;
  }

  /** @returns {boolean} true jika pesan baru diterima, false jika duplikat/ditolak */
  accept(msg) {
    if (!this.accepting) return false;
    if (!this.repos.processed.tryInsert(msg.id, msg)) {
      this.duplicates++;
      this.logger.debug({ id: msg.id }, 'pesan duplikat diabaikan');
      return false;
    }
    this.#schedule(msg);
    return true;
  }

  #schedule(msg) {
    const key = msg.chatId || msg.from;
    const tail = this.chains.get(key) ?? Promise.resolve();
    this.inflight++;
    const p = tail
      .then(() => this.limiter.run(() => this.#run(msg)))
      .catch(() => {})
      .finally(() => {
        this.inflight--;
        if (this.chains.get(key) === p) this.chains.delete(key);
      });
    this.chains.set(key, p);
  }

  async #run(msg) {
    try {
      await this.handle(msg);
      this.processed++;
    } catch (err) {
      this.failed++;
      this.logger.error({ err: err.message, stack: err.stack, id: msg.id }, 'handler pesan gagal');
      this.repos.errors.add({ source: 'inbound', message: err.message, stack: err.stack });
    } finally {
      this.repos.processed.markDone(msg.id);
    }
  }

  /** Setelah restart: proses ulang pesan yang diterima tetapi belum selesai (maks 15 menit lalu). */
  recover(now = Date.now()) {
    this.repos.processed.expirePendingBefore(now - 15 * 60 * 1000);
    const rows = this.repos.processed.pendingSince(now - 15 * 60 * 1000);
    let n = 0;
    for (const r of rows) {
      try {
        this.#schedule(JSON.parse(r.payload));
        n++;
      } catch {
        this.repos.processed.markDone(r.id);
      }
    }
    if (n) this.logger.info({ count: n }, 'pesan masuk yang tertunda dilanjutkan setelah restart');
    return n;
  }

  stopAccepting() {
    this.accepting = false;
  }

  async drain(timeoutMs = 10000) {
    const start = Date.now();
    while (this.inflight > 0 && Date.now() - start < timeoutMs) await new Promise((r) => setTimeout(r, 50));
    return this.inflight === 0;
  }

  stats() {
    return { inflight: this.inflight, processed: this.processed, failed: this.failed, duplicates: this.duplicates };
  }
}
