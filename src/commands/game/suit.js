import { chatCard } from '../../utils/chatDesign.js';
import { pick, award, displayName, POINTS } from '../../services/games/engine.js';

const MOVES = { batu: '✊', gunting: '✌️', kertas: '✋' };
const BEATS = { batu: 'gunting', gunting: 'kertas', kertas: 'batu' };
const ALIAS = { rock: 'batu', scissors: 'gunting', paper: 'kertas', b: 'batu', g: 'gunting', k: 'kertas' };

export default {
  name: 'suit',
  aliases: ['jankenpon'],
  category: 'GAME',
  description: 'Batu-gunting-kertas melawan bot',
  usage: '.suit <batu|gunting|kertas>',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const raw = (ctx.args[0] || '').toLowerCase();
    const mine = MOVES[raw] ? raw : ALIAS[raw];
    if (!mine) {
      ctx.reply(chatCard('Suit', `Pilih salah satu:\n*${p}suit batu* ✊\n*${p}suit gunting* ✌️\n*${p}suit kertas* ✋`, { icon: '✊' }));
      return;
    }
    const bot = pick(Object.keys(MOVES));
    const head = `${displayName(ctx)}: ${MOVES[mine]} *${mine}*\nBot: ${MOVES[bot]} *${bot}*`;
    if (mine === bot) {
      ctx.reply(chatCard('Seri!', `${head}\n\nSama kuat. Coba lagi!`, { icon: '🤝' }));
    } else if (BEATS[mine] === bot) {
      ctx.reply(chatCard('Kamu Menang!', `${head}\n\n🎉 ${award(ctx, POINTS.suit)}`, { icon: '🏆' }));
    } else {
      ctx.reply(chatCard('Bot Menang', `${head}\n\nBelum beruntung, coba lagi!`, { icon: '🤖' }));
    }
  },
};
