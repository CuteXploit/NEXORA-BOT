import { evaluate, formatNumber } from '../../utils/safeMath.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'calc',
  aliases: ['hitung', 'kalkulator'],
  category: 'TOOLS',
  description: 'Kalkulator aman. Mendukung + - * / ^ % ( ), sqrt, sin, cos, log, ln, round, min, max, pi, e',
  usage: '.calc <ekspresi> (mis. .calc (12+8)*3/4)',
  cooldown: 1,
  async run(ctx) {
    const expr = ctx.rawArgs.trim();
    if (!expr) throw new UserError(`Tulis hitungannya, contoh: *${ctx.env.COMMAND_PREFIX}calc (12+8)*3/4* atau *${ctx.env.COMMAND_PREFIX}calc sqrt(144)+2^10*`);
    let result;
    try {
      result = evaluate(expr);
    } catch (err) {
      throw new UserError(`❌ Tidak bisa menghitung: ${err.message}`);
    }
    ctx.reply(`🧮 ${expr}\n= *${formatNumber(result)}*`);
  },
};
