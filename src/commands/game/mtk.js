import { chatCard } from '../../utils/chatDesign.js';
import { LEVELS, makeMath } from '../../services/games/mathgen.js';
import { rnd, startAnswerGame, POINTS } from '../../services/games/engine.js';

export default {
  name: 'mtk',
  aliases: ['matematika', 'hitungcepat'],
  category: 'GAME',
  description: 'Hitung cepat: soal matematika acak (mudah, sedang, sulit)',
  usage: '.mtk [mudah|sedang|sulit]',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const level = (ctx.args[0] || 'mudah').toLowerCase();
    if (!LEVELS.includes(level)) {
      ctx.reply(chatCard('Level Tidak Ada', `Pilihan: ${LEVELS.join(', ')}.\nContoh: *${p}mtk sedang*`, { icon: '⚠️' }));
      return;
    }
    const { text, value } = makeMath(level, rnd);
    startAnswerGame(ctx, {
      game: 'mtk', title: 'Hitung Cepat', icon: '➗', prompt: `Berapa hasil dari:\n\n🧮 *${text}* = ?\n🎚️ Level: ${level}`,
      answers: [String(value)], reveal: String(value), points: POINTS.mtk[level], again: `${p}mtk ${level}`,
    });
  },
};
