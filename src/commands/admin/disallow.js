import { normalizeNumber, isValidNumber } from '../../utils/phone.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'disallow',
  aliases: ['cabutizin'],
  category: 'ADMIN',
  description: 'Cabut izin pengguna',
  usage: '.disallow <nomor>',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const n = normalizeNumber(ctx.args[0]);
    if (!isValidNumber(n)) throw new UserError(`Tulis nomornya, contoh: *${ctx.env.COMMAND_PREFIX}disallow 628123456789*`);
    ctx.app.repos.users.setAllowed(n, false);
    ctx.reply(`✅ Izin ${n} dicabut.`);
  },
};
