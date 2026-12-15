export function settingsRepo(db) {
  const get = db.prepare('SELECT value FROM settings WHERE key = ?');
  const set = db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?,?,?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  );
  return {
    get(key, def = null) {
      const r = get.get(key);
      return r ? r.value : def;
    },
    set(key, value) {
      set.run(key, value == null ? null : String(value), Date.now());
    },
    getBool(key, def = false) {
      const v = this.get(key, null);
      if (v == null) return def;
      return v === '1' || v === 'true';
    },
    setBool(key, v) {
      this.set(key, v ? '1' : '0');
    },
    getNumber(key, def = 0) {
      const v = Number(this.get(key, NaN));
      return Number.isFinite(v) ? v : def;
    },
    delete: (key) => db.prepare('DELETE FROM settings WHERE key = ?').run(key).changes,
    all: () => db.prepare('SELECT key, value FROM settings ORDER BY key').all(),
  };
}

export function adminsRepo(db) {
  return {
    list: () => db.prepare('SELECT number FROM admins ORDER BY created_at').all().map((r) => r.number),
    has: (n) => !!db.prepare('SELECT 1 FROM admins WHERE number = ?').get(String(n)),
    add: (n, by = null) => db.prepare('INSERT OR IGNORE INTO admins (number, added_by, created_at) VALUES (?,?,?)').run(String(n), by, Date.now()).changes > 0,
    remove: (n) => db.prepare('DELETE FROM admins WHERE number = ?').run(String(n)).changes > 0,
  };
}

export function commandConfigRepo(db) {
  const FIELDS = ['enabled', 'access', 'cooldown', 'daily_limit'];
  return {
    get: (cmd) => db.prepare('SELECT * FROM command_config WHERE command = ?').get(cmd),
    all: () => db.prepare('SELECT * FROM command_config ORDER BY command').all(),
    set(cmd, fields) {
      db.prepare('INSERT OR IGNORE INTO command_config (command) VALUES (?)').run(cmd);
      for (const k of Object.keys(fields)) {
        if (!FIELDS.includes(k)) continue;
        db.prepare(`UPDATE command_config SET ${k} = ? WHERE command = ?`).run(
          typeof fields[k] === 'boolean' ? Number(fields[k]) : fields[k],
          cmd,
        );
      }
    },
    reset: (cmd) => db.prepare('DELETE FROM command_config WHERE command = ?').run(cmd).changes,
  };
}
