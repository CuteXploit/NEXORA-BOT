import { chatCard } from '../../utils/chatDesign.js';
import { WORDS } from '../../services/games/data/words.js';
import { chatKeyOf, getSession, endSession, tryStart, pickFresh, award, displayName, touch, normalize, POINTS } from '../../services/games/engine.js';
import { createHangman, guessLetter, isSolved, render } from '../../services/games/hangman.js';

export default {
  name: 'hangman',
  aliases: ['tebakkata'],
  category: 'GAME',
  description: 'Tebak kata huruf demi huruf sebelum nyawa (6) habis',
  usage: '.hangman | .hangman <huruf atau kata>',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const key = chatKeyOf(ctx);
    const raw = normalize(ctx.rawArgs).replace(/\s+/g, '');

    if (!raw) {
      const cur = getSession(key);
      if (cur?.kind === 'hangman') {
        ctx.reply(chatCard('Hangman', `${render(cur.h)}\n\nTebak: *${p}hangman <huruf>*`, { icon: '🔤' }));
        return;
      }
      const h = createHangman(pickFresh(key, 'hangman', WORDS));
      const ok = tryStart(ctx, { kind: 'hangman', game: 'hangman', title: 'Hangman', h, again: `${p}hangman`, howTo: `*${p}hangman <huruf>*` });
      if (!ok) return;
      ctx.reply(chatCard('Hangman', `${render(h)}\n\nTebak huruf: *${p}hangman a*\nTebak seluruh kata: *${p}hangman harimau*\n💡 *${p}hint* (−1 nyawa) • 🏳️ *${p}nyerah*\n⭐ Hadiah: ${POINTS.hangman} poin`, { icon: '🔤' }));
      return;
    }

    const s = getSession(key);
    if (!s || s.kind !== 'hangman') {
      ctx.reply(chatCard('Belum Ada Game', `Mulai dengan *${p}hangman*.`, { icon: '💡' }));
      return;
    }
    if (!/^[a-z]+$/.test(raw)) {
      ctx.reply(chatCard('Input Tidak Valid', 'Gunakan huruf a–z saja.', { icon: '⚠️' }));
      return;
    }
    touch(s);
    const h = s.h;
    const who = displayName(ctx);
    const win = () => {
      endSession(key);
      ctx.reply(chatCard('Kata Tertebak!', `🎉 *${who}* menuntaskan kata *${h.word.toUpperCase()}*!\n\n${award(ctx, POINTS.hangman)}\n\nMain lagi: *${s.again}*`, { icon: '🏆' }));
    };
    const lose = () => {
      endSession(key);
      ctx.reply(chatCard('Nyawa Habis', `💀 Kata yang benar: *${h.word.toUpperCase()}*.\n\nCoba lagi: *${s.again}*`, { icon: '😵' }));
    };

    if (raw.length > 1) {
      // tebak seluruh kata
      if (raw === h.word) {
        for (const c of h.word) h.guessed.add(c);
        win();
      } else {
        h.lives -= 1;
        if (h.lives <= 0) lose();
        else ctx.reply(chatCard('Kata Salah', `❌ *${raw.toUpperCase()}* bukan jawabannya (−1 nyawa).\n\n${render(h)}`, { icon: '🔤' }));
      }
      return;
    }

    const r = guessLetter(h, raw);
    if (r === 'dup') {
      ctx.reply(`ℹ️ Huruf *${raw.toUpperCase()}* sudah pernah ditebak.\n\n${render(h)}`);
    } else if (isSolved(h)) {
      win();
    } else if (h.lives <= 0) {
      lose();
    } else {
      ctx.reply(chatCard(r === 'hit' ? 'Tepat!' : 'Salah', `${r === 'hit' ? `✅ Ada huruf *${raw.toUpperCase()}*!` : `❌ Tidak ada huruf *${raw.toUpperCase()}* (−1 nyawa).`}\n\n${render(h)}`, { icon: '🔤' }));
    }
  },
};
