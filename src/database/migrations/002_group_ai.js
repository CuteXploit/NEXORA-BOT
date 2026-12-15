/** Memori AI dipisahkan per chat (default tetap kompatibel untuk chat pribadi). */
export default {
  version: 2,
  name: 'group_ai_memory_scope',
  up(db) {
    db.exec(`
      ALTER TABLE ai_memory ADD COLUMN chat_key TEXT NOT NULL DEFAULT 'default';
      CREATE INDEX idx_ai_memory_chat ON ai_memory(user_id, chat_key, id);
    `);
  },
};
