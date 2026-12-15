import { normalizeNumber, isValidNumber } from '../../utils/phone.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'resetquota',
  aliases: ['resetkuota'],
  category: 'ADMIN',
  description: 'Reset pemakaian kuota AI hari ini untuk satu pengguna',
  usage: '.resetquota <nomor WhatsApp>',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const { app } = ctx;
    const number = normalizeNumber(ctx.args[0]);
    if (!isValidNumber(number)) {
      throw new UserError(`Tulis nomor WhatsApp pengguna. Contoh: *${ctx.env.COMMAND_PREFIX}resetquota 628123456789*`);
    }

    const user = app.repos.users.getByNumber(number);
    if (!user) throw new UserError(`Pengguna ${number} belum terdaftar di bot.`);

    const removed = app.repos.usage.resetUserFeature(app.quota.today(), 'ai', user.id);
    ctx.reply(`Pemakaian AI hari ini untuk ${number} sudah direset. Kuota sekarang 0/${app.quota.userLimit('ai') || 'tanpa batas'}.`);
  },
};
