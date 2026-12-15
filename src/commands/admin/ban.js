import { normalizeNumber, isValidNumber } from '../../utils/phone.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'ban',
  aliases: ['blokir'],
  category: 'ADMIN',
  description: 'Ban pengguna dari bot',
  usage: '.ban <nomor> [alasan]',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const { app } = ctx;
    const n = normalizeNumber(ctx.args[0]);
    if (!isValidNumber(n)) throw new UserError(`Tulis nomornya, contoh: *${ctx.env.COMMAND_PREFIX}ban 628123456789 spam*`);
    if (app.notifier.isAdmin(n)) throw new UserError('Admin tidak bisa di-ban.');
    const reason = ctx.args.slice(1).join(' ').slice(0, 200) || null;
    const u = app.repos.users.ensure(n);
    app.repos.users.setBan(u.id, true, reason);
    // pesan yang bot mulai sendiri untuk pengguna ini dibatalkan
    app.repos.reminders.suppressAllForUser(u.id);
    ctx.reply(`🚫 ${n} di-ban${reason ? ` (${reason})` : ''}.`);
  },
};
