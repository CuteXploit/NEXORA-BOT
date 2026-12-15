import { chatCard } from '../../utils/chatDesign.js';
import { gameSessions } from './game.js';

export default {
  name: 'jawab',
  aliases: ['answer'],
  category: 'GAME',
  description: 'Jawab pertanyaan kuis yang sedang berlangsung',
  usage: '.jawab <jawaban>',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const key = ctx.msg.chatId || ctx.user.number;
    const session = gameSessions().get(key);
    const answer = ctx.rawArgs.trim().toLowerCase().replace(/[.!?]/g, '');
    if (!session || session.type !== 'quiz') {
      ctx.reply(chatCard('Belum Ada Kuis', `Mulai kuis dengan *${ctx.env.COMMAND_PREFIX}quiz*.`, { icon: '💡' }));
      return;
    }
    if (!answer) {
      ctx.reply(chatCard('Cara Menjawab', `Tulis jawaban setelah perintah.\nContoh: *${ctx.env.COMMAND_PREFIX}jawab jakarta*.`, { icon: '✍️' }));
      return;
    }
    if (session.answer.includes(answer)) {
      gameSessions().delete(key);
      ctx.reply(chatCard('Jawaban Benar!', `🎉 Selamat *${ctx.msg.name || 'Pemain'}*! Kamu berhasil menjawab dengan tepat.\n\nKetik *${ctx.env.COMMAND_PREFIX}quiz* untuk bermain lagi.`, { icon: '🏆' }));
    } else {
      ctx.reply(chatCard('Coba Lagi', 'Jawabanmu belum tepat. Tenang, kesempatan masih ada!', { icon: '🔄' }));
    }
  },
};
