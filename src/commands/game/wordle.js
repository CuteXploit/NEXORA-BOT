import { chatCard } from '../../utils/chatDesign.js';
import { WORDLE_WORDS } from '../../services/games/data/words.js';
import { chatKeyOf, getSession, endSession, tryStart, pickFresh, award, displayName, touch, normalize, POINTS } from '../../services/games/engine.js';
import { scoreGuess, renderRow, WORDLE_LENGTH, WORDLE_TRIES } from '../../services/games/wordle.js';

export default {
  name: 'wordle',
  aliases: [],
  category: 'GAME',
  description: 'Tebak kata 5 huruf dalam 6 kesempatan (🟩 tepat, 🟨 salah posisi, ⬛ tidak ada)',
  usage: '.wordle | .wordle <kata 5 huruf>',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const key = chatKeyOf(ctx);
    const raw = normalize(ctx.rawArgs).replace(/\s+/g, '');

    if (!raw) {
      const cur = getSession(key);
      if (cur?.kind === 'wordle') {
        ctx.reply(chatCard('Wordle', `${cur.rows.map((r) => renderRow(r.guess, r.score)).join('\n') || '_belum ada tebakan_'}\n\nSisa kesempatan: *${WORDLE_TRIES - cur.rows.length}*`, { icon: '🟩' }));
        return;
      }
      const word = pickFresh(key, 'wordle', WORDLE_WORDS);
      const ok = tryStart(ctx, { kind: 'wordle', game: 'wordle', title: 'Wordle', word, rows: [], again: `${p}wordle`, howTo: `*${p}wordle <kata 5 huruf>*` });
      if (!ok) return;
      ctx.reply(chatCard('Wordle', `Aku memilih kata *${WORDLE_LENGTH} huruf* (bahasa Indonesia).\nKamu punya *${WORDLE_TRIES}* kesempatan.\n\n🟩 huruf tepat • 🟨 ada tapi salah posisi • ⬛ tidak ada\n\nTebak: *${p}wordle rumah*\n💡 *${p}hint* • 🏳️ *${p}nyerah*\n⭐ Hadiah: hingga ${POINTS.wordle} poin (makin cepat makin besar)`, { icon: '🟩' }));
      return;
    }

    const s = getSession(key);
    if (!s || s.kind !== 'wordle') {
      ctx.reply(chatCard('Belum Ada Game', `Mulai dengan *${p}wordle*.`, { icon: '💡' }));
      return;
    }
    if (!new RegExp(`^[a-z]{${WORDLE_LENGTH}}$`).test(raw)) {
      ctx.reply(chatCard('Input Tidak Valid', `Tebakan harus tepat *${WORDLE_LENGTH} huruf* (a–z).`, { icon: '⚠️' }));
      return;
    }
    touch(s);
    const score = scoreGuess(raw, s.word);
    s.rows.push({ guess: raw, score });
    const board = s.rows.map((r) => renderRow(r.guess, r.score)).join('\n');
    if (raw === s.word) {
      endSession(key);
      const pts = Math.max(10, POINTS.wordle - (s.rows.length - 1) * 2);
      ctx.reply(chatCard('Wordle Selesai!', `${board}\n\n🎉 *${displayName(ctx)}* menebak *${s.word.toUpperCase()}* dalam ${s.rows.length} kesempatan!\n\n${award(ctx, pts)}\n\nMain lagi: *${s.again}*`, { icon: '🏆' }));
      return;
    }
    if (s.rows.length >= WORDLE_TRIES) {
      endSession(key);
      ctx.reply(chatCard('Kesempatan Habis', `${board}\n\nKata yang benar: *${s.word.toUpperCase()}*.\nCoba lagi: *${s.again}*`, { icon: '😅' }));
      return;
    }
    ctx.reply(chatCard('Wordle', `${board}\n\nSisa kesempatan: *${WORDLE_TRIES - s.rows.length}*`, { icon: '🟩' }));
  },
};
