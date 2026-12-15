export function usageRepo(db) {
  return {
    hit(day, feature, userId, n = 1) {
      db.prepare(
        `INSERT INTO usage_stats (day, feature, user_id, count) VALUES (?,?,?,?)
         ON CONFLICT(day, feature, user_id) DO UPDATE SET count = count + excluded.count`,
      ).run(day, feature, userId, n);
    },
    userCount(day, feature, userId) {
      const r = db.prepare('SELECT count FROM usage_stats WHERE day = ? AND feature = ? AND user_id = ?').get(day, feature, userId);
      return r ? r.count : 0;
    },
    resetUserFeature(day, feature, userId) {
      return db.prepare('DELETE FROM usage_stats WHERE day = ? AND feature = ? AND user_id = ?').run(day, feature, userId).changes;
    },
    dayTotals: (day) =>
      db.prepare('SELECT feature, SUM(count) AS count, COUNT(DISTINCT user_id) AS users FROM usage_stats WHERE day = ? GROUP BY feature ORDER BY count DESC').all(day),
    userDay: (day, userId) =>
      db.prepare('SELECT feature, count FROM usage_stats WHERE day = ? AND user_id = ? ORDER BY feature').all(day, userId),
    activeUsers: (day) => db.prepare('SELECT COUNT(DISTINCT user_id) c FROM usage_stats WHERE day = ?').get(day).c,
    purgeOlderThanDay: (day) => db.prepare('DELETE FROM usage_stats WHERE day < ?').run(day).changes,
  };
}

export function apiUsageRepo(db) {
  return {
    record(day, provider, { requests = 0, tokensIn = 0, tokensOut = 0, errors = 0 } = {}) {
      db.prepare(
        `INSERT INTO api_usage (day, provider, requests, tokens_in, tokens_out, errors) VALUES (?,?,?,?,?,?)
         ON CONFLICT(day, provider) DO UPDATE SET requests = requests + excluded.requests,
           tokens_in = tokens_in + excluded.tokens_in, tokens_out = tokens_out + excluded.tokens_out,
           errors = errors + excluded.errors`,
      ).run(day, provider, requests, tokensIn, tokensOut, errors);
    },
    get(day, provider) {
      return (
        db.prepare('SELECT * FROM api_usage WHERE day = ? AND provider = ?').get(day, provider) || {
          day, provider, requests: 0, tokens_in: 0, tokens_out: 0, errors: 0,
        }
      );
    },
    day: (day) => db.prepare('SELECT * FROM api_usage WHERE day = ? ORDER BY provider').all(day),
  };
}

export function errorsRepo(db) {
  return {
    add({ level = 'error', source = null, message, stack = null, context = null }) {
      return db
        .prepare('INSERT INTO error_logs (level, source, message, stack, context, created_at) VALUES (?,?,?,?,?,?)')
        .run(level, source, String(message).slice(0, 2000), stack ? String(stack).slice(0, 4000) : null, context ? JSON.stringify(context).slice(0, 2000) : null, Date.now())
        .lastInsertRowid;
    },
    recent: (n = 10) => db.prepare('SELECT * FROM error_logs ORDER BY id DESC LIMIT ?').all(n),
    countSince: (ts) => db.prepare('SELECT COUNT(*) c FROM error_logs WHERE created_at >= ?').get(ts).c,
    purgeOlderThan: (ts) => db.prepare('DELETE FROM error_logs WHERE created_at < ?').run(ts).changes,
  };
}
