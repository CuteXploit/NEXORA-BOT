import { FEATURE_DEFAULT_LIMITS } from '../../config/constants.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'setlimit',
  aliases: ['batas'],
  category: 'ADMIN',
  description: 'Atur batas harian per pengguna untuk sebuah fitur (0 = tanpa batas, reset = kembali default)',
  usage: '.setlimit <fitur> <jumlah|reset>',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const { app } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const features = new Set([...Object.keys(FEATURE_DEFAULT_LIMITS), ...app.registry.commands.map((c) => app.registry.featureOf(c))]);
    const feature = (ctx.args[0] || '').toLowerCase();

    if (!feature) {
      const lines = Object.keys(FEATURE_DEFAULT_LIMITS).map((f) => `• ${f}: ${app.quota.userLimit(f) || 'tanpa batas'}`);
      ctx.reply(`*Batas harian per pengguna*\n${lines.join('\n')}\n\nUbah: *${prefix}setlimit <fitur> <jumlah>*`);
      return;
    }
    if (!features.has(feature)) throw new UserError(`Fitur "${feature}" tidak dikenal. Pilihan umum: ${Object.keys(FEATURE_DEFAULT_LIMITS).join(', ')}`);
    const raw = (ctx.args[1] || '').toLowerCase();
    if (raw === 'reset') {
      app.repos.commandConfig.set(feature, { daily_limit: null });
      ctx.reply(`✅ Batas ${feature} dikembalikan ke default (${app.quota.userLimit(feature) || 'tanpa batas'}).`);
      return;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 100000) throw new UserError(`Jumlah harus bilangan bulat 0–100000. Contoh: *${prefix}setlimit ai 50*`);
    app.repos.commandConfig.set(feature, { daily_limit: n });
    ctx.reply(`✅ Batas harian *${feature}* = ${n === 0 ? 'tanpa batas' : n} per pengguna.`);
  },
};
