import { chatCard } from '../../utils/chatDesign.js';
import { gameSessions } from './game.js';

export default {
  name: 'tebakangka',
  aliases: ['angka'],
  category: 'GAME',
  description: 'Main tebak angka 1 sampai 20',
  usage: '.tebakangka [angka]',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const key = ctx.msg.chatId || ctx.user.number;
    const sessions = gameSessions();
    const raw = ctx.args[0];
    if (!raw) {
      const secret = Math.floor(Math.random() * 20) + 1;
      sessions.set(key, { type: 'number', secret, tries: 0, startedAt: Date.now() });
      ctx.reply(chatCard('Number Challenge', `Aku sudah memilih angka rahasia dari *1 sampai 20*.\n\nKetik *${ctx.env.COMMAND_PREFIX}tebakangka <angka>* untuk menebak.\n👥 Semua anggota grup boleh ikut!`, { icon: '🔢' }));
      return;
    }
    const session = sessions.get(key);
    if (!session || session.type !== 'number') {
      ctx.reply(chatCard('Belum Ada Game', `Mulai permainan dengan *${ctx.env.COMMAND_PREFIX}tebakangka*.`, { icon: '💡' }));
      return;
    }
    const guess = Number(raw);
    if (!Number.isInteger(guess) || guess < 1 || guess > 20) {
      ctx.reply(chatCard('Input Tidak Valid', 'Masukkan angka bulat dari 1 sampai 20.', { icon: '⚠️' }));
      return;
    }
    session.tries++;
    if (guess === session.secret) {
      sessions.delete(key);
      ctx.reply(chatCard('You Win!', `🎉 Angka rahasianya adalah *${session.secret}*.\n\nBerhasil ditebak dalam *${session.tries} percobaan*.\nMain lagi dengan *${ctx.env.COMMAND_PREFIX}tebakangka*.`, { icon: '🏆' }));
    } else {
      ctx.reply(chatCard('Belum Tepat', guess < session.secret ? '📈 Tebakanmu masih terlalu kecil. Coba angka yang lebih besar!' : '📉 Tebakanmu terlalu besar. Coba angka yang lebih kecil!', { icon: '🎯' }));
    }
  },
};
