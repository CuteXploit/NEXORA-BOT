import { normalizeSpaces } from '../utils/text.js';

/** Pembatas laju per pengguna dan global (jendela geser 60 detik) + penjaga pesan identik beruntun. */
export class RateLimiter {
  constructor({ perUserPerMin, globalPerMin, now = () => Date.now() }) {
    this.perUser = perUserPerMin;
    this.global = globalPerMin;
    this.now = now;
    this.users = new Map(); // number -> {hits:number[], warned:boolean}
    this.globalHits = [];
    this.dups = new Map(); // number -> {key,count,ts}
    this.dropped = 0;
  }

  #prune(arr, cutoff) {
    while (arr.length && arr[0] <= cutoff) arr.shift();
  }

  /** @returns {'ok'|'warn'|'drop'} */
  hit(number, { exempt = false } = {}) {
    const t = this.now();
    this.#prune(this.globalHits, t - 60000);
    if (this.globalHits.length >= this.global) {
      this.dropped++;
      return 'drop';
    }
    this.globalHits.push(t);
    if (exempt) return 'ok';
    let u = this.users.get(number);
    if (!u) this.users.set(number, (u = { hits: [], warned: false }));
    this.#prune(u.hits, t - 60000);
    if (u.hits.length >= this.perUser) {
      this.dropped++;
      if (!u.warned) {
        u.warned = true;
        return 'warn';
      }
      return 'drop';
    }
    u.warned = false;
    u.hits.push(t);
    return 'ok';
  }

  /** Pesan identik beruntun dalam 30 detik: peringatan sekali, sisanya diabaikan. */
  duplicate(number, text) {
    const key = normalizeSpaces(text).toLowerCase();
    if (!key) return 'ok';
    const t = this.now();
    const d = this.dups.get(number);
    if (!d || d.key !== key || t - d.ts > 30000) {
      this.dups.set(number, { key, count: 1, ts: t });
      return 'ok';
    }
    d.count++;
    d.ts = t;
    if (d.count === 3) return 'warn';
    if (d.count > 3) return 'drop';
    return 'ok';
  }

  gc() {
    const cutoff = this.now() - 120000;
    for (const [k, u] of this.users) if (!u.hits.length || u.hits[u.hits.length - 1] < cutoff) this.users.delete(k);
    for (const [k, d] of this.dups) if (d.ts < cutoff) this.dups.delete(k);
  }
}

export function rateLimitCheck(mctx) {
  const r = mctx.app.rateLimiter.hit(mctx.user.number, { exempt: mctx.isAdmin });
  if (r === 'warn') return { reply: mctx.t('rate_limited') };
  if (r === 'drop') return { silent: true };
  return null;
}

export function duplicateCheck(mctx) {
  if (mctx.msg.type !== 'text' || mctx.msg.interactive) return null;
  const r = mctx.app.rateLimiter.duplicate(mctx.user.number, mctx.msg.text);
  if (r === 'warn') return { reply: mctx.t('dup_warn') };
  if (r === 'drop') return { silent: true };
  return null;
}
