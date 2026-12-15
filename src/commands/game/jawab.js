import { chatCard } from '../../utils/chatDesign.js';
import { chatKeyOf, getSession, endSession, normalize, award, displayName, touch } from '../../services/games/engine.js';

export default {
  name: 'jawab',
  aliases: ['answer'],
  category: 'GAME',
  description: 'Jawab pertanyaan game yang sedang berlangsung',
  usage: '.jawab <jawaban>',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const key = chatKeyOf(ctx);
    const s = getSession(key);
    if (!s) {
      ctx.reply(chatCard('Belum Ada Game', `Mulai permainan dengan *${p}game* untuk melihat daftar, atau langsung *${p}quiz*.`, { icon: '💡' }));
      return;
    }
    if (s.kind !== 'answer') {
      ctx.reply(chatCard('Beda Cara Main', `Game *${s.title}* dimainkan dengan ${s.howTo}.`, { icon: '💡' }));
      return;
    }
    const guess = normalize(ctx.rawArgs);
    if (!guess) {
      ctx.reply(chatCard('Cara Menjawab', `Tulis jawaban setelah perintah.\nContoh: *${p}jawab jakarta*\n\n💡 *${p}hint* untuk petunjuk.`, { icon: '✍️' }));
      return;
    }
    touch(s);
    if (s.answers.includes(guess)) {
      endSession(key);
      const pts = Math.max(1, s.points - s.hints * Math.ceil(s.points / 4));
      const line = award(ctx, pts);
      ctx.reply(
        chatCard('Jawaban Benar!', `🎉 Selamat *${displayName(ctx)}*! Jawabannya *${s.reveal}*.\n\n${line}\n\nMain lagi: *${s.again}*`, { icon: '🏆' }),
      );
    } else {
      ctx.reply(`❌ *${displayName(ctx)}*, jawabanmu belum tepat. Coba lagi!`);
    }
  },
};
