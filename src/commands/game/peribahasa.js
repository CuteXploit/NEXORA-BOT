import { PROVERBS } from '../../services/games/data/proverbs.js';
import { chatKeyOf, pickFresh, startAnswerGame, POINTS } from '../../services/games/engine.js';

export default {
  name: 'peribahasa',
  aliases: [],
  category: 'GAME',
  description: 'Lengkapi bagian peribahasa yang hilang',
  usage: '.peribahasa',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const [text, ...answers] = pickFresh(chatKeyOf(ctx), 'peribahasa', PROVERBS);
    startAnswerGame(ctx, {
      game: 'peribahasa', title: 'Lengkapi Peribahasa', icon: '📜',
      prompt: `Lengkapi bagian yang kosong:\n\n📜 _${text}_`,
      answers, reveal: answers[0], points: POINTS.peribahasa, again: `${ctx.env.COMMAND_PREFIX}peribahasa`,
    });
  },
};
