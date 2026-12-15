import { normalizeNumber, isValidNumber } from '../../utils/phone.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'unban',
  aliases: ['bukablokir'],
  category: 'ADMIN',
  description: 'Cabut ban pengguna',
  usage: '.unban <nomor>',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const n = normalizeNumber(ctx.args[0]);
    if (!isValidNumber(n)) throw new UserError(`Tulis nomornya, contoh: *${ctx.env.COMMAND_PREFIX}unban 628123456789*`);
    const u = ctx.app.repos.users.getByNumber(n);
    if (!u || !u.banned) throw new UserError('Nomor itu tidak sedang di-ban.');
    ctx.app.repos.users.setBan(u.id, false);
    ctx.reply(`✅ Ban ${n} dicabut.`);
  },
};
