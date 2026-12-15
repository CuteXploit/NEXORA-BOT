import { chatCard } from '../../utils/chatDesign.js';
import { rnd } from '../../services/games/engine.js';

const FACE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export default {
  name: 'dadu',
  aliases: ['dice'],
  category: 'GAME',
  description: 'Lempar 1 sampai 6 dadu',
  usage: '.dadu [jumlah 1-6]',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const n = ctx.args[0] ? Number(ctx.args[0]) : 1;
    if (!Number.isInteger(n) || n < 1 || n > 6) {
      ctx.reply(chatCard('Jumlah Dadu', 'Pilih jumlah dadu 1 sampai 6. Contoh: *' + ctx.env.COMMAND_PREFIX + 'dadu 2*', { icon: '⚠️' }));
      return;
    }
    const rolls = Array.from({ length: n }, () => rnd(6) + 1);
    const total = rolls.reduce((a, b) => a + b, 0);
    ctx.reply(chatCard('Lempar Dadu', `🎲 ${rolls.map((r) => `${FACE[r - 1]} *${r}*`).join('  ')}${n > 1 ? `\n\nTotal: *${total}*` : ''}`, { icon: '🎲' }));
  },
};
