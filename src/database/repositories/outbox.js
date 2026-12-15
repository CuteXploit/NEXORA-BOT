export function outboxRepo(db) {
  const selectDue = db.prepare(
    `SELECT * FROM outbox WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id LIMIT ?`,
  );
  const markSending = db.prepare(`UPDATE outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ?`);
  const byId = db.prepare('SELECT * FROM outbox WHERE id = ?');

  const claim = db.transaction((now, limit) => {
    const rows = selectDue.all(now, limit);
    for (const r of rows) markSending.run(r.id);
    return rows.map((r) => byId.get(r.id));
  });

  return {
    insert({ to, category = 'reply', payload, mediaPath = null, nextAttemptAt = Date.now(), status = 'pending', lastError = null }) {
      return db
        .prepare(
          `INSERT INTO outbox (to_number, category, payload, media_path, status, next_attempt_at, last_error, created_at)
           VALUES (?,?,?,?,?,?,?,?)`,
        )
        .run(String(to), category, JSON.stringify(payload), mediaPath, status, nextAttemptAt, lastError, Date.now()).lastInsertRowid;
    },
    get: (id) => byId.get(id),
    claimDue: (now, limit = 10) => claim(now, limit),
    markSent: (id, waId, now = Date.now()) =>
      db.prepare(`UPDATE outbox SET status = 'sent', wa_message_id = ?, sent_at = ?, last_error = NULL WHERE id = ?`).run(waId ?? null, now, id),
    markRetry: (id, nextAt, err) =>
      db.prepare(`UPDATE outbox SET status = 'pending', next_attempt_at = ?, last_error = ? WHERE id = ?`).run(nextAt, String(err).slice(0, 500), id),
    markDead: (id, err) =>
      db.prepare(`UPDATE outbox SET status = 'dead', last_error = ? WHERE id = ?`).run(String(err).slice(0, 500), id),
    markFailedByWaId(waId, err) {
      return db.prepare('UPDATE outbox SET last_error = ? WHERE wa_message_id = ?').run(String(err).slice(0, 500), waId).changes;
    },
    resetSending: () => db.prepare(`UPDATE outbox SET status = 'pending' WHERE status = 'sending'`).run().changes,
    stats() {
      const rows = db.prepare('SELECT status, COUNT(*) c FROM outbox GROUP BY status').all();
      const s = { pending: 0, sending: 0, sent: 0, dead: 0 };
      for (const r of rows) s[r.status] = r.c;
      const old = db.prepare(`SELECT MIN(created_at) m FROM outbox WHERE status = 'pending'`).get().m;
      s.oldestPendingMs = old ? Date.now() - old : 0;
      return s;
    },
    deadList: (n = 10) => db.prepare(`SELECT * FROM outbox WHERE status = 'dead' ORDER BY id DESC LIMIT ?`).all(n),
    pendingForNumber: (num) => db.prepare(`SELECT * FROM outbox WHERE to_number = ? AND status IN ('pending','sending')`).all(String(num)),
    purgeFinishedOlderThan: (ts) =>
      db.prepare(`DELETE FROM outbox WHERE status IN ('sent','dead') AND created_at < ?`).run(ts).changes,
    mediaPathsInUse: () =>
      db.prepare(`SELECT media_path FROM outbox WHERE media_path IS NOT NULL AND status IN ('pending','sending')`).all().map((r) => r.media_path),
  };
}

export function processedRepo(db) {
  return {
    /** true jika baru (belum pernah diproses); false jika duplikat. */
    tryInsert(id, payload, now = Date.now()) {
      return db
        .prepare(`INSERT OR IGNORE INTO processed_messages (id, status, payload, received_at) VALUES (?, 'pending', ?, ?)`)
        .run(id, JSON.stringify(payload), now).changes === 1;
    },
    markDone: (id) => db.prepare(`UPDATE processed_messages SET status = 'done', payload = NULL WHERE id = ?`).run(id),
    pendingSince: (ts) =>
      db.prepare(`SELECT id, payload FROM processed_messages WHERE status = 'pending' AND received_at >= ? ORDER BY received_at`).all(ts),
    expirePendingBefore: (ts) =>
      db.prepare(`UPDATE processed_messages SET status = 'done', payload = NULL WHERE status = 'pending' AND received_at < ?`).run(ts).changes,
    purgeOlderThan: (ts) => db.prepare('DELETE FROM processed_messages WHERE received_at < ?').run(ts).changes,
    count: () => db.prepare('SELECT COUNT(*) c FROM processed_messages').get().c,
  };
}
