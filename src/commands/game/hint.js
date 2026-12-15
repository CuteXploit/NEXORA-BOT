import { chatCard } from '../../utils/chatDesign.js';
import { chatKeyOf, getSession, maskPattern, rnd, touch, endSession } from '../../services/games/engine.js';
import { revealOne, isSolved, render as renderHangman } from '../../services/games/hangman.js';
import { WORDLE_LENGTH } from '../../services/games/wordle.js';

export default {
  name: 'hint',
  aliases: ['petunjuk'],
  category: 'GAME',
  description: 'Minta petunjuk untuk game yang sedang berjalan (mengurangi hadiah poin)',
  usage: '.hint',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const key = chatKeyOf(ctx);
    const s = getSession(key);
    if (!s) {
      ctx.reply(chatCard('Belum Ada Game', `Mulai dulu dengan *${p}game*.`, { icon: '💡' }));
      return;
    }
    touch(s);
    if (s.kind === 'answer') {
      s.hints = Math.min(2, s.hints + 1);
      ctx.reply(chatCard('Petunjuk', `${maskPattern(s.reveal, s.hints)}\n\n_(${[...s.reveal.replace(/\s/g, '')].length} huruf/angka; hadiah poin berkurang)_`, { icon: '💡' }));
      return;
    }
    if (s.kind === 'hangman') {
      const h = s.h;
      if (h.lives <= 1) {
        ctx.reply(chatCard('Tidak Bisa', 'Nyawa tinggal satu, hint tidak tersedia. Semangat!', { icon: '⚠️' }));
        return;
      }
      const c = revealOne(h, rnd);
      h.lives -= 1; // harga sebuah hint: satu nyawa
      if (isSolved(h)) {
        endSession(key);
        ctx.reply(chatCard('Kata Terbuka', `Hint membuka huruf terakhir. Kata: *${h.word.toUpperCase()}*\n\nTidak ada poin untuk game yang diselesaikan dengan hint terakhir. Main lagi: *${p}hangman*`, { icon: '🔤' }));
        return;
      }
      ctx.reply(chatCard('Petunjuk', `Huruf *${c.toUpperCase()}* dibuka (−1 nyawa).\n\n${renderHangman(h)}`, { icon: '💡' }));
      return;
    }
    if (s.kind === 'wordle') {
      const solved = new Set();
      s.rows.forEach((r) => r.score.forEach((x, i) => x === 'g' && solved.add(i)));
      const open = [...Array(WORDLE_LENGTH).keys()].filter((i) => !solved.has(i));
      const i = open[rnd(open.length)];
      ctx.reply(chatCard('Petunjuk', `Huruf ke-*${i + 1}* adalah *${s.word[i].toUpperCase()}*.`, { icon: '💡' }));
      return;
    }
    if (s.kind === 'number') {
      s.hinted = true;
      const parity = s.secret % 2 === 0 ? 'genap' : 'ganjil';
      const mid = Math.ceil((s.min + s.max) / 2);
      ctx.reply(chatCard('Petunjuk', `Angka rahasia itu *${parity}* dan ${s.secret >= mid ? `ada di *${mid}–${s.max}*` : `ada di *${s.min}–${mid - 1}*`}.`, { icon: '💡' }));
      return;
    }
    ctx.reply(chatCard('Tidak Ada Hint', `Game *${s.title}* tidak punya petunjuk. Hentikan dengan *${p}nyerah*.`, { icon: '💡' }));
  },
};
