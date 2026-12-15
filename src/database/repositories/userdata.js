import crypto from 'node:crypto';

export function notesRepo(db) {
  return {
    add: (userId, text) => db.prepare('INSERT INTO notes (user_id, text, created_at) VALUES (?,?,?)').run(userId, text, Date.now()).lastInsertRowid,
    list: (userId) => db.prepare('SELECT * FROM notes WHERE user_id = ? ORDER BY id').all(userId),
    remove: (userId, id) => db.prepare('DELETE FROM notes WHERE user_id = ? AND id = ?').run(userId, id).changes > 0,
    clear: (userId) => db.prepare('DELETE FROM notes WHERE user_id = ?').run(userId).changes,
    count: (userId) => db.prepare('SELECT COUNT(*) c FROM notes WHERE user_id = ?').get(userId).c,
  };
}

export function todosRepo(db) {
  return {
    add: (userId, text) => db.prepare('INSERT INTO todos (user_id, text, created_at) VALUES (?,?,?)').run(userId, text, Date.now()).lastInsertRowid,
    list: (userId) => db.prepare('SELECT * FROM todos WHERE user_id = ? ORDER BY id').all(userId),
    setDone: (userId, id, done) => db.prepare('UPDATE todos SET done = ? WHERE user_id = ? AND id = ?').run(done ? 1 : 0, userId, id).changes > 0,
    remove: (userId, id) => db.prepare('DELETE FROM todos WHERE user_id = ? AND id = ?').run(userId, id).changes > 0,
    clear: (userId) => db.prepare('DELETE FROM todos WHERE user_id = ?').run(userId).changes,
    clearDone: (userId) => db.prepare('DELETE FROM todos WHERE user_id = ? AND done = 1').run(userId).changes,
    count: (userId) => db.prepare('SELECT COUNT(*) c FROM todos WHERE user_id = ?').get(userId).c,
  };
}

export function remindersRepo(db) {
  return {
    add: (userId, text, dueAt) =>
      db.prepare('INSERT INTO reminders (user_id, text, due_at, created_at) VALUES (?,?,?,?)').run(userId, text, dueAt, Date.now()).lastInsertRowid,
    listPending: (userId) => db.prepare(`SELECT * FROM reminders WHERE user_id = ? AND status = 'pending' ORDER BY due_at`).all(userId),
    countPending: (userId) => db.prepare(`SELECT COUNT(*) c FROM reminders WHERE user_id = ? AND status = 'pending'`).get(userId).c,
    cancel: (userId, id) =>
      db.prepare(`UPDATE reminders SET status = 'cancelled' WHERE user_id = ? AND id = ? AND status = 'pending'`).run(userId, id).changes > 0,
    /** Pengingat jatuh tempo (termasuk yang terlewat saat bot mati) beserta data pengguna. */
    due: (now, limit = 50) =>
      db
        .prepare(
          `SELECT r.id, r.text, r.due_at, u.id AS user_id, u.number, u.opted_in, u.lang, u.banned
           FROM reminders r JOIN users u ON u.id = r.user_id
           WHERE r.status = 'pending' AND r.due_at <= ? ORDER BY r.due_at LIMIT ?`,
        )
        .all(now, limit),
    markSent: (id, now = Date.now()) => db.prepare(`UPDATE reminders SET status = 'sent', sent_at = ? WHERE id = ?`).run(now, id),
    markSuppressed: (id) => db.prepare(`UPDATE reminders SET status = 'suppressed' WHERE id = ?`).run(id),
    suppressAllForUser: (userId) =>
      db.prepare(`UPDATE reminders SET status = 'suppressed' WHERE user_id = ? AND status = 'pending'`).run(userId).changes,
    purgeFinishedOlderThan: (ts) => db.prepare(`DELETE FROM reminders WHERE status != 'pending' AND created_at < ?`).run(ts).changes,
  };
}

/** Konfirmasi dua langkah (broadcast, hapus data) memakai kode sekali pakai yang kedaluwarsa. */
export function pendingActionsRepo(db) {
  return {
    create(userId, kind, payload = null, ttlMs = 5 * 60 * 1000) {
      db.prepare('DELETE FROM pending_actions WHERE user_id = ? AND kind = ?').run(userId, kind);
      const code = String(crypto.randomInt(100000, 1000000));
      db.prepare('INSERT INTO pending_actions (user_id, kind, code, payload, expires_at) VALUES (?,?,?,?,?)').run(
        userId, kind, code, payload == null ? null : JSON.stringify(payload), Date.now() + ttlMs,
      );
      return code;
    },
    /** Mengembalikan {payload} jika kode benar dan belum kedaluwarsa, lalu menghapusnya. */
    consume(userId, kind, code) {
      const row = db.prepare('SELECT * FROM pending_actions WHERE user_id = ? AND kind = ?').get(userId, kind);
      if (!row) return null;
      if (row.expires_at < Date.now()) {
        db.prepare('DELETE FROM pending_actions WHERE id = ?').run(row.id);
        return null;
      }
      if (row.code !== String(code)) return null;
      db.prepare('DELETE FROM pending_actions WHERE id = ?').run(row.id);
      return { payload: row.payload ? JSON.parse(row.payload) : null };
    },
    peek: (userId, kind) => db.prepare('SELECT * FROM pending_actions WHERE user_id = ? AND kind = ? AND expires_at >= ?').get(userId, kind, Date.now()),
    purgeExpired: () => db.prepare('DELETE FROM pending_actions WHERE expires_at < ?').run(Date.now()).changes,
  };
}

/** Ekspor dan hapus seluruh data seorang pengguna (.mydata dan .deletemydata). */
export function userDataRepo(db) {
  const tables = [
    ['messages', 'SELECT id, direction, type, body, media_mime, created_at FROM messages WHERE user_id = ? ORDER BY id'],
    ['ai_memory', 'SELECT role, content, created_at FROM ai_memory WHERE user_id = ? ORDER BY id'],
    ['ai_preferences', 'SELECT chat_key, key, value FROM ai_preferences WHERE user_id = ?'],
    ['notes', 'SELECT id, text, created_at FROM notes WHERE user_id = ? ORDER BY id'],
    ['todos', 'SELECT id, text, done, created_at FROM todos WHERE user_id = ? ORDER BY id'],
    ['reminders', 'SELECT id, text, due_at, status, created_at FROM reminders WHERE user_id = ? ORDER BY id'],
    ['usage_stats', 'SELECT day, feature, count FROM usage_stats WHERE user_id = ? ORDER BY day'],
    ['game_scores', 'SELECT chat_key, points, wins, updated_at FROM game_scores WHERE user_id = ?'],
  ];
  return {
    export(userId) {
      const user = db.prepare('SELECT number, name, lang, persona, opted_in, opted_in_at, opted_out_at, first_seen_at, last_seen_at, message_count FROM users WHERE id = ?').get(userId);
      const out = { exported_at: new Date().toISOString(), profile: user };
      for (const [name, sql] of tables) out[name] = db.prepare(sql).all(userId);
      return out;
    },
    /** Menghapus semua data pengguna. Mengembalikan jumlah baris yang dihapus per tabel. */
    deleteAll(userId) {
      const user = db.prepare('SELECT number FROM users WHERE id = ?').get(userId);
      const counts = {};
      const tx = db.transaction(() => {
        for (const t of ['messages', 'ai_memory', 'ai_preferences', 'notes', 'todos', 'reminders', 'usage_stats', 'game_scores', 'pending_actions']) {
          counts[t] = db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(userId).changes;
        }
        if (user) {
          counts.outbox = db.prepare(`DELETE FROM outbox WHERE to_number = ? AND status IN ('pending','sending','dead')`).run(user.number).changes;
          counts.processed = db.prepare('DELETE FROM processed_messages WHERE payload LIKE ?').run(`%"from":"${user.number}"%`).changes;
        }
        // Baris pengguna dikosongkan (bukan dihapus) agar jendela layanan 24 jam tetap tercatat
        // untuk pesan konfirmasi, dan status ban tidak bisa dihindari dengan menghapus data.
        // Opt-in direset ke "tidak": bot tidak boleh menghubungi lebih dulu.
        counts.users = db
          .prepare(
            `UPDATE users SET name = NULL, lang = 'id', persona = 'asisten', allowed = 0, opted_in = 0,
             opted_in_at = NULL, opted_out_at = NULL, stt_auto = 0, last_media_id = NULL,
             last_media_type = NULL, last_media_at = NULL, message_count = 0, first_seen_at = ?
             WHERE id = ?`,
          )
          .run(Date.now(), userId).changes;
      });
      tx();
      return counts;
    },
  };
}
