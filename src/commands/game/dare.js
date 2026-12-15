import { chatCard } from '../../utils/chatDesign.js';
import { DARES } from '../../services/games/data/truthdare.js';
import { chatKeyOf, pickFresh, displayName } from '../../services/games/engine.js';

export default {
  name: 'dare',
  aliases: ['tantangan'],
  category: 'GAME',
  description: 'Tantangan seru untuk grup (Dare), aman dan sopan',
  usage: '.dare',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    ctx.reply(chatCard('Dare', `🔥 *${displayName(ctx)}*, tantanganmu:\n\n🎯 ${pickFresh(chatKeyOf(ctx), 'dare', DARES)}\n\n_Boleh lewati kalau tidak nyaman._`, { icon: '😈' }));
  },
};
