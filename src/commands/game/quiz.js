import { chatCard } from '../../utils/chatDesign.js';
import { QUIZ, QUIZ_CATEGORIES } from '../../services/games/data/quiz.js';
import { chatKeyOf, pickFresh, startAnswerGame, POINTS } from '../../services/games/engine.js';

export default {
  name: 'quiz',
  aliases: ['kuis'],
  category: 'GAME',
  description: 'Kuis pengetahuan: umum, sains, geografi, sejarah, teknologi, matematika',
  usage: '.quiz [kategori|list]',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const arg = (ctx.args[0] || '').toLowerCase();
    if (arg === 'list' || arg === 'kategori') {
      ctx.reply(
        chatCard('Kategori Kuis', Object.entries(QUIZ_CATEGORIES).map(([k, v]) => `• *${p}quiz ${k}* — ${v}`).join('\n'), { icon: '🧠' }),
      );
      return;
    }
    let bank = QUIZ;
    if (arg) {
      if (!QUIZ_CATEGORIES[arg]) {
        ctx.reply(chatCard('Kategori Tidak Ada', `Pilihan: ${Object.keys(QUIZ_CATEGORIES).join(', ')}.\nLihat detail: *${p}quiz list*`, { icon: '⚠️' }));
        return;
      }
      bank = QUIZ.filter((x) => x.c === arg);
    }
    const item = pickFresh(chatKeyOf(ctx), `quiz:${arg || 'all'}`, bank);
    startAnswerGame(ctx, {
      game: 'quiz', title: 'Quiz Challenge', icon: '🧠', prompt: `❓ *${item.q}*\n🏷️ Kategori: ${item.c}`,
      answers: item.a, reveal: item.a[0], points: POINTS.quiz, again: `${p}quiz${arg ? ` ${arg}` : ''}`,
    });
  },
};
