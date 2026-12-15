import { FLAGS } from '../../services/games/data/flags.js';
import { chatKeyOf, pickFresh, startAnswerGame, POINTS } from '../../services/games/engine.js';

export default {
  name: 'tebakbendera',
  aliases: ['bendera'],
  category: 'GAME',
  description: 'Tebak nama negara dari emoji benderanya',
  usage: '.tebakbendera',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const item = pickFresh(chatKeyOf(ctx), 'bendera', FLAGS);
    startAnswerGame(ctx, {
      game: 'bendera', title: 'Tebak Bendera', icon: '🏳️',
      prompt: `Bendera negara apakah ini?\n\n${item.flag}`,
      answers: item.answers, reveal: item.name, points: POINTS.bendera, again: `${ctx.env.COMMAND_PREFIX}tebakbendera`,
    });
  },
};
