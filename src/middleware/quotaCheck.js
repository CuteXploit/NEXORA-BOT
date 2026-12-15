/** Kuota harian per pengguna per fitur (admin dikecualikan). */
export function quotaCheck(mctx) {
  if (mctx.isAdmin || !mctx.command) return null;
  const feature = mctx.app.registry.featureOf(mctx.command);
  const q = mctx.app.quota;
  const limit = mctx.eff.dailyLimit ?? q.userLimit(feature);
  if (!limit) return null;
  const used = q.userUsage(mctx.user.id, feature);
  if (used >= limit) return { reply: mctx.t('quota_exceeded', { feature, used, limit }) };
  return null;
}
