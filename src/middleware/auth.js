/** Semua pemeriksaan hak akses ada di sini (middleware), bukan di tiap command. */

export function getAccessMode(app) {
  return app.repos.settings.get('access_mode', app.env.ACCESS_MODE);
}

export function banCheck(mctx) {
  if (mctx.user.banned) return { reply: mctx.t('banned') };
  return null;
}

export function allowlistCheck(mctx) {
  if (getAccessMode(mctx.app) !== 'allowlist') return null;
  if (mctx.isAdmin || mctx.user.allowed) return null;
  if (mctx.command?.public) return null;
  return { reply: mctx.t('not_allowed') };
}

/** Akses per command: admin-only dan status aktif/nonaktif (command_config dari database). */
export function commandAccessCheck(mctx) {
  const { command, eff } = mctx;
  if (!command) return null;
  if (!eff.enabled && !mctx.isAdmin) return { reply: mctx.t('feature_disabled', { cmd: command.name }) };
  if (eff.access === 'admin' && !mctx.isAdmin) return { reply: mctx.t('admin_only') };
  return null;
}
