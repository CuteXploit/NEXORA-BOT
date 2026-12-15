export function aiRepo(db) {
  return {
    memory: {
      add(userId, role, content, tokens, now = Date.now(), chatKey = 'default') {
        db.prepare('INSERT INTO ai_memory (user_id, role, content, tokens, created_at, chat_key) VALUES (?,?,?,?,?,?)').run(userId, role, content, tokens, now, chatKey);
      },
      /** Riwayat terbaru yang muat dalam anggaran token dan belum kedaluwarsa (urut kronologis). */
      recent(userId, { maxTokens = 2000, ttlMs = 24 * 3600 * 1000, now = Date.now(), chatKey = 'default' } = {}) {
        const rows = db
          .prepare('SELECT role, content, tokens FROM ai_memory WHERE user_id = ? AND chat_key = ? AND created_at >= ? ORDER BY id DESC')
          .all(userId, chatKey, now - ttlMs);
        const picked = [];
        let total = 0;
        for (const r of rows) {
          if (total + r.tokens > maxTokens) break;
          total += r.tokens;
          picked.push({ role: r.role, content: r.content });
        }
        return picked.reverse();
      },
      count: (userId, chatKey = null) => chatKey == null ? db.prepare('SELECT COUNT(*) c FROM ai_memory WHERE user_id = ?').get(userId).c : db.prepare('SELECT COUNT(*) c FROM ai_memory WHERE user_id = ? AND chat_key = ?').get(userId, chatKey).c,
      clear: (userId, chatKey = null) => chatKey == null ? db.prepare('DELETE FROM ai_memory WHERE user_id = ?').run(userId).changes : db.prepare('DELETE FROM ai_memory WHERE user_id = ? AND chat_key = ?').run(userId, chatKey).changes,
      purgeOlderThan: (ts) => db.prepare('DELETE FROM ai_memory WHERE created_at < ?').run(ts).changes,
      /** Buang entri terlama agar total token per pengguna tidak membengkak. */
      trim(userId, maxTokens, chatKey = 'default') {
        const rows = db.prepare('SELECT id, tokens FROM ai_memory WHERE user_id = ? AND chat_key = ? ORDER BY id DESC').all(userId, chatKey);
        let total = 0;
        const drop = [];
        for (const r of rows) {
          total += r.tokens;
          if (total > maxTokens) drop.push(r.id);
        }
        const del = db.prepare('DELETE FROM ai_memory WHERE id = ?');
        for (const id of drop) del.run(id);
        return drop.length;
      },
      list: (userId, n = 6, chatKey = 'default') =>
        db.prepare('SELECT role, content, created_at FROM ai_memory WHERE user_id = ? AND chat_key = ? ORDER BY id DESC LIMIT ?').all(userId, chatKey, n).reverse(),
    },
    prefs: {
      get(userId, key, def = null, chatKey = 'default') {
        const r = db.prepare('SELECT value FROM ai_preferences WHERE user_id = ? AND chat_key = ? AND key = ?').get(userId, chatKey, key);
        return r ? r.value : def;
      },
      set(userId, key, value, chatKey = 'default') {
        db.prepare(
          `INSERT INTO ai_preferences (user_id, chat_key, key, value) VALUES (?,?,?,?)
           ON CONFLICT(user_id, chat_key, key) DO UPDATE SET value = excluded.value`,
        ).run(userId, chatKey, key, value == null ? null : String(value));
      },
      delete: (userId, key, chatKey = 'default') =>
        db.prepare('DELETE FROM ai_preferences WHERE user_id = ? AND chat_key = ? AND key = ?').run(userId, chatKey, key).changes,
      all: (userId) => db.prepare('SELECT chat_key, key, value FROM ai_preferences WHERE user_id = ?').all(userId),
    },
  };
}
