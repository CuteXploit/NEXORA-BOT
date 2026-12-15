import { chatCard } from '../../utils/chatDesign.js';
import { pick } from '../../services/games/engine.js';

export default {
  name: 'pilih',
  aliases: ['choose'],
  category: 'GAME',
  description: 'Bot memilihkan satu dari beberapa opsi (pisahkan dengan koma atau "atau")',
  usage: '.pilih makan nasi, makan mie, diet',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const options = ctx.rawArgs.split(/\s*(?:,|\||\batau\b)\s*/i).map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) {
      ctx.reply(chatCard('Cara Pakai', `Tulis minimal dua opsi.\nContoh: *${ctx.env.COMMAND_PREFIX}pilih nasi goreng, mie ayam, bakso*`, { icon: '💡' }));
      return;
    }
    if (options.length > 20) {
      ctx.reply(chatCard('Terlalu Banyak', 'Maksimal 20 opsi.', { icon: '⚠️' }));
      return;
    }
    ctx.reply(chatCard('Pilihan Bot', `🎯 Aku pilih: *${pick(options).slice(0, 200)}*\n\n_dari ${options.length} opsi_`, { icon: '🎯' }));
  },
};
