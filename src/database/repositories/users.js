const UPDATABLE = new Set([
  'name', 'lang', 'persona', 'allowed', 'banned', 'ban_reason', 'opted_in', 'opted_in_at', 'opted_out_at',
  'welcomed_at', 'stt_auto', 'last_inbound_at', 'last_media_id', 'last_media_type', 'last_media_at', 'last_seen_at',
]);

export function usersRepo(db) {
  const byNumber = db.prepare('SELECT * FROM users WHERE number = ?');
  const byId = db.prepare('SELECT * FROM users WHERE id = ?');
  const insert = db.prepare(
    'INSERT INTO users (number, name, first_seen_at, last_seen_at) VALUES (?, ?, ?, ?)',
  );

  return {
    getByNumber: (n) => byNumber.get(String(n)),
    getById: (id) => byId.get(id),

    /** Ambil pengguna; buat jika belum ada. */
    ensure(number, name = null, now = Date.now()) {
      let u = byNumber.get(String(number));
      if (!u) {
        insert.run(String(number), name, now, now);
        u = byNumber.get(String(number));
      }
      return u;
    },

    /** Catat pesan masuk (membuka jendela layanan 24 jam). */
    touchInbound(id, { now = Date.now(), name = null } = {}) {
      db.prepare(
        `UPDATE users SET last_inbound_at = ?, last_seen_at = ?, message_count = message_count + 1,
         name = COALESCE(?, name) WHERE id = ?`,
      ).run(now, now, name, id);
      return byId.get(id);
    },

    update(id, fields) {
      const keys = Object.keys(fields).filter((k) => UPDATABLE.has(k));
      if (!keys.length) return byId.get(id);
      const sql = `UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
      db.prepare(sql).run(...keys.map((k) => (typeof fields[k] === 'boolean' ? Number(fields[k]) : fields[k])), id);
      return byId.get(id);
    },

    setOptIn(id, now = Date.now()) {
      return this.update(id, { opted_in: 1, opted_in_at: now, opted_out_at: null });
    },
    setOptOut(id, now = Date.now()) {
      return this.update(id, { opted_in: 0, opted_out_at: now });
    },
    setBan(id, banned, reason = null) {
      return this.update(id, { banned: banned ? 1 : 0, ban_reason: banned ? reason : null });
    },
    setAllowed(number, allowed) {
      const u = this.ensure(number);
      return this.update(u.id, { allowed: allowed ? 1 : 0 });
    },
    rememberMedia(id, mediaId, type, now = Date.now()) {
      return this.update(id, { last_media_id: mediaId, last_media_type: type, last_media_at: now });
    },

    /** Pengguna yang boleh dihubungi bot lebih dulu: opt-in, tidak berhenti, tidak diban. */
    listBroadcastable() {
      return db.prepare('SELECT * FROM users WHERE opted_in = 1 AND banned = 0 ORDER BY id').all();
    },
    count: () => db.prepare('SELECT COUNT(*) c FROM users').get().c,
    countOptedIn: () => db.prepare('SELECT COUNT(*) c FROM users WHERE opted_in = 1').get().c,
    countBanned: () => db.prepare('SELECT COUNT(*) c FROM users WHERE banned = 1').get().c,
    countActiveSince: (ts) => db.prepare('SELECT COUNT(*) c FROM users WHERE last_seen_at >= ?').get(ts).c,
    listAllowed: () => db.prepare('SELECT number FROM users WHERE allowed = 1 ORDER BY id').all().map((r) => r.number),
    listBanned: () => db.prepare('SELECT number, ban_reason FROM users WHERE banned = 1 ORDER BY id').all(),
  };
}

/** Apakah bot boleh membalas bebas (non-template) ke pengguna ini? */
export function inServiceWindow(user, now = Date.now(), windowMs = 24 * 60 * 60 * 1000) {
  return !!user?.last_inbound_at && now - user.last_inbound_at < windowMs;
}
