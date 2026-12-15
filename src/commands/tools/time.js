import { formatTime } from '../../utils/time.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'time',
  aliases: ['jam', 'waktu'],
  category: 'TOOLS',
  description: 'Jam sekarang (zona bot atau zona lain, mis. Asia/Tokyo)',
  usage: '.time [zona waktu]',
  cooldown: 2,
  async run(ctx) {
    const tz = ctx.args[0] || ctx.env.BOT_TZ;
    let out;
    try {
      out = formatTime(Date.now(), tz, ctx.lang);
    } catch {
      throw new UserError(`Zona waktu "${tz}" tidak dikenal. Contoh: *${ctx.env.COMMAND_PREFIX}time Asia/Tokyo*, *${ctx.env.COMMAND_PREFIX}time America/New_York*`);
    }
    ctx.reply(`🕒 ${out}\n_Zona: ${tz}_`);
  },
};
