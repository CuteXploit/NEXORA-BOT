export function messagesRepo(db) {
  return {
    add({ userId, direction, waId = null, type, body = null, mediaId = null, mime = null, replyTo = null, now = Date.now() }) {
      return db
        .prepare(
          `INSERT INTO messages (user_id, direction, wa_id, type, body, media_id, media_mime, reply_to_wa_id, created_at)
           VALUES (?,?,?,?,?,?,?,?,?)`,
        )
        .run(userId, direction, waId, type, body, mediaId, mime, replyTo, now).lastInsertRowid;
    },
    findByWaId: (waId) => (waId ? db.prepare('SELECT * FROM messages WHERE wa_id = ? ORDER BY id DESC LIMIT 1').get(waId) : undefined),
    /** Pesan terbaru (masuk dan keluar) untuk dashboard admin. */
    recent: (n = 50) =>
      db
        .prepare(
          `SELECT m.id, m.direction, m.type, m.body, m.created_at, u.number, u.name
           FROM messages m JOIN users u ON u.id = m.user_id ORDER BY m.id DESC LIMIT ?`,
        )
        .all(n),
    purgeOlderThan: (ts) => db.prepare('DELETE FROM messages WHERE created_at < ?').run(ts).changes,
    countSince: (ts, direction = 'in') =>
      db.prepare('SELECT COUNT(*) c FROM messages WHERE created_at >= ? AND direction = ?').get(ts, direction).c,
    countAll: () => db.prepare('SELECT COUNT(*) c FROM messages').get().c,
    lastForUser: (userId, n = 10) =>
      db.prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, n),
  };
}
