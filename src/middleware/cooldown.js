/** Cooldown per pengguna per command (detik), diatur di metadata command atau command_config. */
export class CooldownStore {
  constructor(now = () => Date.now()) {
    this.now = now;
    this.last = new Map();
  }

  /** @returns {number} detik tersisa (0 = boleh jalan). Jika boleh, langsung dicatat. */
  take(userId, commandName, seconds) {
    if (!seconds) return 0;
    const key = `${userId}:${commandName}`;
    const t = this.now();
    const prev = this.last.get(key) ?? -Infinity;
    const remain = Math.ceil((prev + seconds * 1000 - t) / 1000);
    if (remain > 0) return remain;
    this.last.set(key, t);
    return 0;
  }

  gc(maxAgeMs = 3600000) {
    const cutoff = this.now() - maxAgeMs;
    for (const [k, v] of this.last) if (v < cutoff) this.last.delete(k);
  }
}

export function cooldownCheck(mctx) {
  if (mctx.isAdmin || !mctx.command) return null;
  const remain = mctx.app.cooldowns.take(mctx.user.id, mctx.command.name, mctx.eff.cooldown);
  if (remain > 0) return { reply: mctx.t('cooldown', { s: remain, cmd: mctx.command.name }) };
  return null;
}
