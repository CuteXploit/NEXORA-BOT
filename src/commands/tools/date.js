import { formatDate } from '../../utils/time.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'date',
  aliases: ['tanggal'],
  category: 'TOOLS',
  description: 'Tanggal hari ini (zona bot atau zona lain)',
  usage: '.date [zona waktu]',
  cooldown: 2,
  async run(ctx) {
    const tz = ctx.args[0] || ctx.env.BOT_TZ;
    let out;
    try {
      out = formatDate(Date.now(), tz, ctx.lang);
    } catch {
      throw new UserError(`Zona waktu "${tz}" tidak dikenal. Contoh: *${ctx.env.COMMAND_PREFIX}date Asia/Tokyo*`);
    }
    ctx.reply(`📅 ${out}\n_Zona: ${tz}_`);
  },
};
