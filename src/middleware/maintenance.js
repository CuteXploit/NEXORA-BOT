/** Mode maintenance: hanya admin yang dilayani (kecuali command public seperti .stop). */
export function isMaintenance(app) {
  return app.repos.settings.getBool('maintenance', false);
}

export function maintenanceCheck(mctx) {
  if (!isMaintenance(mctx.app)) return null;
  if (mctx.isAdmin) return null;
  if (mctx.command?.public) return null;
  return { reply: mctx.t('maintenance') };
}
