import { RIDDLES } from '../../services/games/data/riddles.js';
import { chatKeyOf, pickFresh, startAnswerGame, POINTS } from '../../services/games/engine.js';

export default {
  name: 'tebakan',
  aliases: ['tebaktebakan'],
  category: 'GAME',
  description: 'Tebak-tebakan klasik yang bikin mikir',
  usage: '.tebakan',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const [text, ...answers] = pickFresh(chatKeyOf(ctx), 'tebakan', RIDDLES);
    startAnswerGame(ctx, {
      game: 'tebakan', title: 'Tebak-tebakan', icon: '🤔', prompt: `🤔 *${text}*`,
      answers, reveal: answers[0], points: POINTS.tebakan, again: `${ctx.env.COMMAND_PREFIX}tebakan`,
    });
  },
};
