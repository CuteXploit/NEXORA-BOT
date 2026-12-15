export default {
  version: 1,
  name: 'init',
  up(db) {
    db.exec(`
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE admins (
        number TEXT PRIMARY KEY,
        added_by TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        number TEXT NOT NULL UNIQUE,
        name TEXT,
        lang TEXT NOT NULL DEFAULT 'id',
        persona TEXT NOT NULL DEFAULT 'asisten',
        allowed INTEGER NOT NULL DEFAULT 0,
        banned INTEGER NOT NULL DEFAULT 0,
        ban_reason TEXT,
        opted_in INTEGER NOT NULL DEFAULT 0,
        opted_in_at INTEGER,
        opted_out_at INTEGER,
        welcomed_at INTEGER,
        stt_auto INTEGER NOT NULL DEFAULT 0,
        last_inbound_at INTEGER,
        last_media_id TEXT,
        last_media_type TEXT,
        last_media_at INTEGER,
        first_seen_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        message_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        direction TEXT NOT NULL CHECK (direction IN ('in','out')),
        wa_id TEXT,
        type TEXT NOT NULL,
        body TEXT,
        media_id TEXT,
        media_mime TEXT,
        reply_to_wa_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_messages_user ON messages(user_id, created_at);
      CREATE INDEX idx_messages_wa ON messages(wa_id);
      CREATE INDEX idx_messages_created ON messages(created_at);

      CREATE TABLE ai_memory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user','assistant')),
        content TEXT NOT NULL,
        tokens INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_ai_memory_user ON ai_memory(user_id, id);

      CREATE TABLE ai_preferences (
        user_id INTEGER NOT NULL,
        chat_key TEXT NOT NULL DEFAULT 'default',
        key TEXT NOT NULL,
        value TEXT,
        PRIMARY KEY (user_id, chat_key, key)
      );

      CREATE TABLE command_config (
        command TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 1,
        access TEXT,
        cooldown INTEGER,
        daily_limit INTEGER
      );

      CREATE TABLE usage_stats (
        day TEXT NOT NULL,
        feature TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, feature, user_id)
      );

      CREATE TABLE api_usage (
        day TEXT NOT NULL,
        provider TEXT NOT NULL,
        requests INTEGER NOT NULL DEFAULT 0,
        tokens_in INTEGER NOT NULL DEFAULT 0,
        tokens_out INTEGER NOT NULL DEFAULT 0,
        errors INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, provider)
      );

      CREATE TABLE error_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level TEXT NOT NULL,
        source TEXT,
        message TEXT NOT NULL,
        stack TEXT,
        context TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_error_logs_created ON error_logs(created_at);

      CREATE TABLE processed_messages (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'pending',
        payload TEXT,
        received_at INTEGER NOT NULL
      );
      CREATE INDEX idx_processed_received ON processed_messages(received_at);

      CREATE TABLE outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        to_number TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'reply',
        payload TEXT NOT NULL,
        media_path TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','sending','sent','dead')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at INTEGER NOT NULL,
        last_error TEXT,
        wa_message_id TEXT,
        created_at INTEGER NOT NULL,
        sent_at INTEGER
      );
      CREATE INDEX idx_outbox_due ON outbox(status, next_attempt_at);
      CREATE INDEX idx_outbox_wa ON outbox(wa_message_id);

      CREATE TABLE reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        due_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','sent','suppressed','cancelled')),
        created_at INTEGER NOT NULL,
        sent_at INTEGER
      );
      CREATE INDEX idx_reminders_due ON reminders(status, due_at);

      CREATE TABLE notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_notes_user ON notes(user_id);

      CREATE TABLE todos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_todos_user ON todos(user_id);

      CREATE TABLE pending_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        code TEXT NOT NULL,
        payload TEXT,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX idx_pending_user ON pending_actions(user_id, kind);
    `);
  },
};
