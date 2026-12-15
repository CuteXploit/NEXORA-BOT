/** Skor game per chat (grup atau chat pribadi) dan per pengguna. */
export default {
  version: 3,
  name: 'game_scores',
  up(db) {
    db.exec(`
      CREATE TABLE game_scores (
        chat_key TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        points INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (chat_key, user_id)
      );
      CREATE INDEX idx_game_scores_user ON game_scores(user_id);
      CREATE INDEX idx_game_scores_chat ON game_scores(chat_key, points DESC);
    `);
  },
};
