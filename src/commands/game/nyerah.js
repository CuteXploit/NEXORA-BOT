import { chatCard } from '../../utils/chatDesign.js';
import { chatKeyOf, getSession, endSession } from '../../services/games/engine.js';

export default {
  name: 'nyerah',
  aliases: ['menyerah', 'giveup', 'stopgame'],
  category: 'GAME',
  description: 'Akhiri game yang sedang berjalan dan lihat jawabannya',
  usage: '.nyerah',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const key = chatKeyOf(ctx);
    const s = getSession(key);
    if (!s) {
      ctx.reply(chatCard('Tidak Ada Game', 'Saat ini tidak ada game yang berjalan.', { icon: '💡' }));
      return;
    }
    endSession(key);
    const reveal = s.reveal ?? s.h?.word ?? s.word ?? (s.secret != null ? String(s.secret) : null);
    ctx.reply(
      chatCard('Game Berakhir', `Game *${s.title}* dihentikan.${reveal ? `\n\nJawabannya: *${String(reveal).toUpperCase()}*` : ''}\n\nMain lagi? Ketik *${ctx.env.COMMAND_PREFIX}game*.`, { icon: '🏳️' }),
    );
  },
};
