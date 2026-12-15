import { chatCard } from '../../utils/chatDesign.js';
import { chatKeyOf, getSession, endSession, tryStart, rnd, award, displayName, touch, POINTS } from '../../services/games/engine.js';

const LEVELS = {
  mudah: { max: 20, tries: Infinity },
  sedang: { max: 100, tries: 10 },
  sulit: { max: 1000, tries: 12 },
};

export default {
  name: 'tebakangka',
  aliases: ['angka'],
  category: 'GAME',
  description: 'Tebak angka rahasia (mudah 1-20, sedang 1-100, sulit 1-1000)',
  usage: '.tebakangka [mudah|sedang|sulit] | .tebakangka <angka>',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const key = chatKeyOf(ctx);
    const raw = (ctx.args[0] || '').toLowerCase();

    if (!raw || LEVELS[raw]) {
      const level = raw || 'mudah';
      const L = LEVELS[level];
      const ok = tryStart(ctx, {
        kind: 'number', game: 'angka', title: 'Tebak Angka', level, min: 1, max: L.max, secret: rnd(L.max) + 1,
        triesLeft: L.tries, tries: 0, hinted: false, again: `${p}tebakangka ${level}`, howTo: `*${p}tebakangka <angka>*`,
      });
      if (!ok) return;
      ctx.reply(
        chatCard(
          'Number Challenge',
          `Aku sudah memilih angka rahasia dari *1 sampai ${L.max}* (level ${level}).\n${L.tries === Infinity ? 'Kesempatan tidak terbatas.' : `Kesempatan: *${L.tries}* tebakan.`}\n\nTebak: *${p}tebakangka <angka>*\n💡 *${p}hint* • 🏳️ *${p}nyerah*\n⭐ Hadiah: ${POINTS.angka[level]} poin\n👥 Semua anggota grup boleh ikut!`,
          { icon: '🔢' },
        ),
      );
      return;
    }

    const s = getSession(key);
    if (!s || s.kind !== 'number') {
      ctx.reply(chatCard('Belum Ada Game', `Mulai permainan dengan *${p}tebakangka*.`, { icon: '💡' }));
      return;
    }
    const guess = Number(raw);
    if (!Number.isInteger(guess) || guess < s.min || guess > s.max) {
      ctx.reply(chatCard('Input Tidak Valid', `Masukkan angka bulat dari ${s.min} sampai ${s.max}.`, { icon: '⚠️' }));
      return;
    }
    touch(s);
    s.tries++;
    s.triesLeft--;
    if (guess === s.secret) {
      endSession(key);
      const base = POINTS.angka[s.level];
      const pts = Math.max(1, s.hinted ? Math.ceil(base / 2) : base);
      ctx.reply(chatCard('You Win!', `🎉 *${displayName(ctx)}* benar! Angka rahasianya *${s.secret}*, tertebak dalam *${s.tries}* percobaan.\n\n${award(ctx, pts)}\n\nMain lagi: *${s.again}*`, { icon: '🏆' }));
      return;
    }
    if (s.triesLeft <= 0) {
      endSession(key);
      ctx.reply(chatCard('Kesempatan Habis', `Angka rahasianya adalah *${s.secret}*. Coba lagi dengan *${s.again}*.`, { icon: '😅' }));
      return;
    }
    const left = s.triesLeft === Infinity ? '' : `\nSisa kesempatan: *${s.triesLeft}*`;
    ctx.reply(chatCard('Belum Tepat', `${guess < s.secret ? '📈 Terlalu kecil. Coba angka yang lebih besar!' : '📉 Terlalu besar. Coba angka yang lebih kecil!'}${left}`, { icon: '🎯' }));
  },
};
