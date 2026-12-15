import { WORDS } from '../../services/games/data/words.js';
import { chatKeyOf, pickFresh, shuffle, startAnswerGame, POINTS } from '../../services/games/engine.js';

export default {
  name: 'acakkata',
  aliases: ['acak'],
  category: 'GAME',
  description: 'Susun huruf yang diacak menjadi kata yang benar',
  usage: '.acakkata',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const item = pickFresh(chatKeyOf(ctx), 'acak', WORDS);
    let scrambled = item.w;
    for (let i = 0; i < 10 && scrambled === item.w; i++) scrambled = shuffle([...item.w]).join('');
    startAnswerGame(ctx, {
      game: 'acak', title: 'Acak Kata', icon: '🔀',
      prompt: `Susun huruf ini menjadi kata:\n\n🔀 *${[...scrambled].join(' ').toUpperCase()}*\n🏷️ Kategori: ${item.c}`,
      answers: [item.w], reveal: item.w, points: POINTS.acak, again: `${ctx.env.COMMAND_PREFIX}acakkata`,
    });
  },
};
