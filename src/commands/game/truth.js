import { chatCard } from '../../utils/chatDesign.js';
import { TRUTHS } from '../../services/games/data/truthdare.js';
import { chatKeyOf, pickFresh, displayName } from '../../services/games/engine.js';

export default {
  name: 'truth',
  aliases: ['jujur'],
  category: 'GAME',
  description: 'Pertanyaan jujur seru untuk grup (Truth)',
  usage: '.truth',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    ctx.reply(chatCard('Truth', `🗣️ *${displayName(ctx)}*, jawab dengan jujur:\n\n❓ ${pickFresh(chatKeyOf(ctx), 'truth', TRUTHS)}`, { icon: '🫣' }));
  },
};
