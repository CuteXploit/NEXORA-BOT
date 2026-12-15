export function gamesRepo(db) {
  return {
    /** Tambah poin (dan satu kemenangan) untuk pengguna di sebuah chat. */
    award(chatKey, userId, points, now = Date.now()) {
      db.prepare(
        `INSERT INTO game_scores (chat_key, user_id, points, wins, updated_at) VALUES (?,?,?,1,?)
         ON CONFLICT(chat_key, user_id) DO UPDATE SET points = points + excluded.points, wins = wins + 1, updated_at = excluded.updated_at`,
      ).run(chatKey, userId, points, now);
      return this.mine(chatKey, userId);
    },
    mine: (chatKey, userId) => db.prepare('SELECT points, wins FROM game_scores WHERE chat_key = ? AND user_id = ?').get(chatKey, userId) ?? { points: 0, wins: 0 },
    /** Papan skor satu chat (grup). */
    top: (chatKey, n = 10) =>
      db
        .prepare(
          `SELECT g.points, g.wins, u.name, u.number FROM game_scores g JOIN users u ON u.id = g.user_id
           WHERE g.chat_key = ? ORDER BY g.points DESC, g.wins DESC, g.updated_at ASC LIMIT ?`,
        )
        .all(chatKey, n),
    /** Total semua chat milik satu pengguna + peringkatnya di antara semua pemain (tanpa membuka identitas orang lain). */
    total(userId) {
      const me = db.prepare('SELECT COALESCE(SUM(points),0) AS points, COALESCE(SUM(wins),0) AS wins FROM game_scores WHERE user_id = ?').get(userId);
      const players = db.prepare('SELECT COUNT(DISTINCT user_id) AS c FROM game_scores').get().c;
      const ahead = me.points
        ? db.prepare('SELECT COUNT(*) AS c FROM (SELECT user_id, SUM(points) AS p FROM game_scores GROUP BY user_id HAVING p > ?)').get(me.points).c
        : players;
      return { ...me, rank: me.points ? ahead + 1 : null, players };
    },
  };
}
