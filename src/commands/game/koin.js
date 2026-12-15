import { chatCard } from '../../utils/chatDesign.js';
import { rnd } from '../../services/games/engine.js';

export default {
  name: 'koin',
  aliases: ['coin', 'lemparkoin'],
  category: 'GAME',
  description: 'Lempar koin: angka atau gambar',
  usage: '.koin',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    ctx.reply(chatCard('Lempar Koin', rnd(2) === 0 ? '🪙 Hasilnya: *ANGKA*' : '🪙 Hasilnya: *GAMBAR*', { icon: '🪙' }));
  },
};
