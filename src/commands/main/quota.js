import { FEATURE_DEFAULT_LIMITS } from '../../config/constants.js';

export default {
  name: 'quota',
  aliases: ['kuota'],
  category: 'MAIN',
  description: 'Sisa kuota harian fitur Anda',
  usage: '.quota',
  cooldown: 3,
  async run(ctx) {
    const { app } = ctx;
    const lines = ['*Kuota harian Anda*'];
    for (const feature of Object.keys(FEATURE_DEFAULT_LIMITS)) {
      const limit = app.quota.userLimit(feature);
      if (!limit) continue;
      const used = app.quota.userUsage(ctx.user.id, feature);
      lines.push(`• ${feature}: ${used}/${limit} (sisa ${Math.max(0, limit - used)})`);
    }
    lines.push('', 'Kuota direset setiap hari pukul 00:00 (' + app.env.BOT_TZ + ').');
    if (ctx.isAdmin) lines.push('_Admin tidak dikenai kuota per pengguna._');
    ctx.reply(lines.join('\n'));
  },
};
