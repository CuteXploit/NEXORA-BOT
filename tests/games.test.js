import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeApp, cleanup, send, texts, lastText, USER, USER2 } from './helpers.js';
import { getSession, endSession, SESSION_TTL_MS, normalize, maskPattern } from '../src/services/games/engine.js';
import { scoreGuess } from '../src/services/games/wordle.js';
import { botMove, winner, newBoard } from '../src/services/games/xo.js';
import { makeMath, LEVELS } from '../src/services/games/mathgen.js';
import { createHangman, guessLetter, isSolved, MAX_LIVES } from '../src/services/games/hangman.js';
import { QUIZ, QUIZ_CATEGORIES } from '../src/services/games/data/quiz.js';
import { WORDS, WORDLE_WORDS } from '../src/services/games/data/words.js';
import { FLAGS } from '../src/services/games/data/flags.js';
import { PROVERBS } from '../src/services/games/data/proverbs.js';
import { RIDDLES } from '../src/services/games/data/riddles.js';

let app;
const GROUP = '120363111111@g.us';
afterEach(() => {
  if (app) {
    endSession(USER);
    endSession(GROUP);
    cleanup(app);
  }
});
beforeEach(async () => {
  app = await makeApp();
  app.cooldowns.take = () => 0;
  Object.defineProperty(app.adapter, 'enforcesServiceWindow', { get: () => false }); // seperti adapter Baileys: JID grup tidak punya jendela 24 jam
});

const inGroup = (who, text) => send(app, who, text, { chatId: GROUP, isGroup: true, name: who === USER ? 'Budi' : 'Sari' });
const pm = (text) => send(app, USER, text, { name: 'Budi' });
const points = (chatKey, number = USER) => app.repos.games.mine(chatKey, app.repos.users.getByNumber(number).id).points;

describe('data game', () => {
  it('bank soal konsisten dan tidak ada yang kosong', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(80);
    for (const x of QUIZ) {
      expect(QUIZ_CATEGORIES[x.c], x.q).toBeTruthy();
      expect(x.a.length).toBeGreaterThan(0);
      for (const a of x.a) expect(normalize(a), x.q).toBe(a); // jawaban sudah dalam bentuk ternormalisasi
    }
    for (const c of Object.keys(QUIZ_CATEGORIES)) expect(QUIZ.filter((x) => x.c === c).length, c).toBeGreaterThanOrEqual(5);
    expect(new Set(QUIZ.map((x) => x.q)).size).toBe(QUIZ.length);
  });
  it('kata Wordle tepat 5 huruf dan unik; kata Hangman a-z minimal 5 huruf', () => {
    expect(WORDLE_WORDS.every((w) => /^[a-z]{5}$/.test(w))).toBe(true);
    expect(new Set(WORDLE_WORDS).size).toBe(WORDLE_WORDS.length);
    expect(WORDS.every((x) => /^[a-z]{5,}$/.test(x.w) && x.c)).toBe(true);
    expect(new Set(WORDS.map((x) => x.w)).size).toBe(WORDS.length);
  });
  it('bendera, peribahasa, dan tebakan lengkap', () => {
    expect(FLAGS.length).toBeGreaterThanOrEqual(50);
    expect(FLAGS.every((f) => f.flag.length >= 4 && f.answers.length)).toBe(true);
    expect(new Set(FLAGS.map((f) => f.flag)).size).toBe(FLAGS.length);
    expect(PROVERBS.every((p) => p[0].includes('____') && p.length >= 2)).toBe(true);
    expect(RIDDLES.every((r) => r.length >= 2)).toBe(true);
  });
});

describe('logika murni', () => {
  it('normalize: huruf besar, titik, aksen', () => {
    expect(normalize('W.R. Supratman')).toBe('wr supratman');
    expect(normalize('  Kuala-Lumpur! ')).toBe('kuala lumpur');
    expect(normalize('Brasília')).toBe('brasilia');
  });
  it('maskPattern membuka huruf pertama, level 2 membuka lebih banyak', () => {
    expect(maskPattern('jakarta', 1)).toBe('j _ _ _ _ _ _');
    expect(maskPattern('jakarta', 2)).toBe('j _ k _ r _ a');
  });
  it('wordle: huruf ganda dinilai seperti aslinya', () => {
    expect(scoreGuess('bunga', 'bunga')).toEqual(['g', 'g', 'g', 'g', 'g']);
    expect(scoreGuess('aaaaa', 'bunga')).toEqual(['b', 'b', 'b', 'b', 'g']);
    expect(scoreGuess('rumah', 'bunga')).toEqual(['b', 'g', 'b', 'y', 'b']);
    // 'a' kedua di posisi lain tetap kuning karena jawaban punya dua 'a'
    expect(scoreGuess('kakak', 'sapia')).toEqual(['b', 'g', 'b', 'y', 'b']);
  });
  it('xo: bot menang jika bisa, memblokir jika perlu, tidak menimpa kotak', () => {
    const b = newBoard();
    b[0] = 'O'; b[1] = 'O'; b[3] = 'X'; b[4] = 'X';
    expect(botMove(b, 'O', 'X', () => 0)).toBe(2); // menang
    const c = newBoard();
    c[0] = 'X'; c[1] = 'X'; c[4] = 'O';
    expect(botMove(c, 'O', 'X', () => 0)).toBe(2); // blokir
    for (let i = 0; i < 200; i++) {
      const d = newBoard();
      d[4] = 'X';
      const m = botMove(d, 'O', 'X', (n) => Math.floor(Math.random() * n));
      expect(d[m]).toBeNull();
    }
    expect(winner(['X', 'X', 'X', null, null, null, null, null, null])).toBe('X');
  });
  it('soal matematika: nilai cocok dengan teks, bilangan bulat, tanpa pembagian sisa', () => {
    for (const level of LEVELS) {
      for (let i = 0; i < 300; i++) {
        const { text, value } = makeMath(level, (n) => Math.floor(Math.random() * n));
        const expr = text.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-');
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(Function(`return (${expr})`)()).toBe(value);
      }
    }
  });
  it('hangman: kalah setelah 6 tebakan salah, menang jika semua huruf terbuka', () => {
    const h = createHangman({ w: 'abc', c: 'x' });
    for (const l of 'qwerty') guessLetter(h, l);
    expect(h.lives).toBe(0);
    const g = createHangman({ w: 'aab', c: 'x' });
    expect(guessLetter(g, 'a')).toBe('hit');
    expect(guessLetter(g, 'a')).toBe('dup');
    expect(isSolved(g)).toBe(false);
    guessLetter(g, 'b');
    expect(isSolved(g)).toBe(true);
    expect(g.lives).toBe(MAX_LIVES);
  });
});

describe('kuis dan game berjawaban (.jawab)', () => {
  it('quiz → jawaban benar memberi poin dan mengakhiri game', async () => {
    await pm('.quiz sains');
    const s = getSession(USER);
    expect(s).toMatchObject({ kind: 'answer', game: 'quiz' });
    expect(lastText(app)).toMatch(/Kategori: sains/i);
    await pm(`.jawab ${s.answers[0].toUpperCase()}!`);
    expect(lastText(app)).toMatch(/Jawaban Benar/i);
    expect(getSession(USER)).toBeNull();
    expect(points(USER)).toBe(10);
  });
  it('jawaban salah tidak mengakhiri game dan tidak memberi poin', async () => {
    await pm('.quiz');
    await pm('.jawab zzzzz');
    expect(lastText(app)).toMatch(/belum tepat/i);
    expect(getSession(USER)).not.toBeNull();
    expect(points(USER)).toBe(0);
  });
  it('kategori tidak dikenal ditolak dengan pesan ramah, daftar kategori tersedia', async () => {
    await pm('.quiz fisika');
    expect(lastText(app)).toMatch(/Kategori Tidak Ada/i);
    await pm('.quiz list');
    expect(lastText(app)).toMatch(/geografi/i);
  });
  it('hint memperkecil hadiah poin', async () => {
    await pm('.quiz');
    await pm('.hint');
    expect(lastText(app)).toMatch(/Petunjuk/i);
    const s = getSession(USER);
    await pm(`.jawab ${s.answers[0]}`);
    expect(points(USER)).toBe(7); // 10 - ceil(10/4)
  });
  it.each([
    ['.acakkata', 'acak'],
    ['.tebakbendera', 'bendera'],
    ['.peribahasa', 'peribahasa'],
    ['.tebakan', 'tebakan'],
    ['.mtk sedang', 'mtk'],
  ])('%s bisa dimulai dan diselesaikan', async (cmd, game) => {
    await pm(cmd);
    const s = getSession(USER);
    expect(s.game).toBe(game);
    await pm(`.jawab ${s.answers[0]}`);
    expect(lastText(app)).toMatch(/Jawaban Benar/i);
    expect(points(USER)).toBeGreaterThan(0);
  });
  it('.jawab tanpa game, atau pada game yang caranya berbeda, memberi arahan', async () => {
    await pm('.jawab halo');
    expect(lastText(app)).toMatch(/Belum Ada Game/i);
    await pm('.hangman');
    await pm('.jawab a');
    expect(lastText(app)).toMatch(/Beda Cara Main/i);
  });
  it('.nyerah membuka jawaban dan mengakhiri game', async () => {
    await pm('.tebakbendera');
    const s = getSession(USER);
    await pm('.nyerah');
    expect(lastText(app).toLowerCase()).toContain(s.reveal);
    expect(getSession(USER)).toBeNull();
  });
});

describe('game langsung', () => {
  it('tebakangka sedang: petunjuk, tebakan salah, lalu benar', async () => {
    await pm('.tebakangka sedang');
    const s = getSession(USER);
    expect(s.max).toBe(100);
    const wrong = s.secret === 1 ? 2 : 1;
    await pm(`.tebakangka ${wrong}`);
    expect(lastText(app)).toMatch(/Sisa kesempatan: \*9\*/i);
    await pm('.hint');
    expect(lastText(app)).toMatch(/genap|ganjil/i);
    await pm(`.tebakangka ${s.secret}`);
    expect(lastText(app)).toMatch(/You Win/i);
    expect(points(USER)).toBe(5); // hint memotong hadiah sedang (10) menjadi separuh
  });
  it('tebakangka: input di luar rentang ditolak, kesempatan habis membuka angka', async () => {
    await pm('.tebakangka sedang');
    const s = getSession(USER);
    await pm('.tebakangka 500');
    expect(lastText(app)).toMatch(/Input Tidak Valid/i);
    const wrongs = [...Array(12).keys()].map((i) => i + 1).filter((n) => n !== s.secret).slice(0, 10);
    for (const n of wrongs) await pm(`.tebakangka ${n}`); // pesan identik beruntun akan ditolak anti-duplikat
    expect(lastText(app)).toContain(String(s.secret));
    expect(getSession(USER)).toBeNull();
  });
  it('hangman: menang dengan menebak semua huruf', async () => {
    await pm('.hangman');
    const { h } = getSession(USER);
    for (const c of new Set(h.word)) await pm(`.hangman ${c}`);
    expect(lastText(app)).toMatch(/Kata Tertebak/i);
    expect(points(USER)).toBe(15);
  });
  it('hangman: kalah setelah nyawa habis dan huruf ganda tidak mengurangi nyawa', async () => {
    await pm('.hangman');
    const { h } = getSession(USER);
    const wrong = [...'qxzjwvkfb'].filter((c) => !h.word.includes(c));
    await pm(`.hangman ${wrong[0]}`);
    await pm(`.hangman ${wrong[0]}`);
    expect(getSession(USER).h.lives).toBe(5);
    for (const c of wrong.slice(1, 6)) await pm(`.hangman ${c}`);
    expect(lastText(app)).toMatch(/Nyawa Habis/i);
    expect(getSession(USER)).toBeNull();
  });
  it('hangman: menebak seluruh kata langsung menang, kata salah −1 nyawa', async () => {
    await pm('.hangman');
    const { h } = getSession(USER);
    await pm('.hangman tidakmungkinbenar');
    expect(getSession(USER).h.lives).toBe(5);
    await pm(`.hangman ${h.word}`);
    expect(lastText(app)).toMatch(/Kata Tertebak/i);
  });
  it('wordle: tebakan harus 5 huruf; menebak benar memberi poin', async () => {
    await pm('.wordle');
    const s = getSession(USER);
    await pm('.wordle abc');
    expect(lastText(app)).toMatch(/5 huruf/i);
    await pm('.hint');
    expect(lastText(app)).toMatch(/Huruf ke-/i);
    await pm(`.wordle ${s.word}`);
    expect(lastText(app)).toMatch(/Wordle Selesai/i);
    expect(points(USER)).toBe(20);
  });
  it('wordle: kesempatan habis setelah 6 tebakan salah', async () => {
    await pm('.wordle');
    const s = getSession(USER);
    const wrongs = WORDLE_WORDS.filter((w) => w !== s.word).slice(0, 6);
    for (const w of wrongs) await pm(`.wordle ${w}`);
    expect(lastText(app)).toMatch(/Kesempatan Habis/i);
    expect(lastText(app)).toContain(s.word.toUpperCase());
  });
  it('xo: pemain bisa bermain sampai selesai dan kotak terisi ditolak', async () => {
    await pm('.xo');
    await pm('.xo 5');
    await pm('.xo 5');
    expect(lastText(app)).toMatch(/Kotak Terisi/i);
    for (let guard = 0; guard < 6 && getSession(USER); guard++) {
      const free = getSession(USER).board.map((v, i) => (v ? 0 : i + 1)).filter(Boolean);
      await pm(`.xo ${free[0]}`);
    }
    expect(getSession(USER)).toBeNull();
    expect(texts(app).at(-1)).toMatch(/Menang|Seri/i);
  });
  it('suit: hasil valid, argumen tidak valid memberi petunjuk', async () => {
    await pm('.suit batu');
    expect(lastText(app)).toMatch(/Seri|Kamu Menang|Bot Menang/i);
    await pm('.suit pisau');
    expect(lastText(app)).toMatch(/Pilih salah satu/i);
  });
  it('dadu, koin, pilih, truth, dare', async () => {
    await pm('.dadu 3');
    expect(lastText(app)).toMatch(/Total/i);
    await pm('.dadu 9');
    expect(lastText(app)).toMatch(/1 sampai 6/i);
    await pm('.koin');
    expect(lastText(app)).toMatch(/ANGKA|GAMBAR/i);
    await pm('.pilih nasi, mie, bakso');
    expect(lastText(app)).toMatch(/Aku pilih/i);
    await pm('.pilih sendirian');
    expect(lastText(app)).toMatch(/minimal dua/i);
    await pm('.truth');
    expect(lastText(app)).toMatch(/jawab dengan jujur/i);
    await pm('.dare');
    expect(lastText(app)).toMatch(/tantanganmu/i);
  });
});

describe('game di grup', () => {
  it('anggota lain tidak bisa menimpa game yang sedang berjalan; siapa cepat dia dapat', async () => {
    await inGroup(USER, '.quiz');
    const s = getSession(GROUP);
    expect(s).toBeTruthy();
    await inGroup(USER2, '.tebakbendera');
    expect(lastText(app)).toMatch(/Game Sedang Berjalan/i);
    expect(getSession(GROUP)).toBe(s);
    await inGroup(USER2, `.jawab ${s.answers[0]}`);
    expect(lastText(app)).toMatch(/Sari/i);
    expect(points(GROUP, USER2)).toBe(10);
    expect(points(GROUP, USER)).toBe(0);
  });
  it('di chat pribadi game baru langsung menggantikan yang lama', async () => {
    await pm('.quiz');
    await pm('.tebakbendera');
    expect(getSession(USER).game).toBe('bendera');
  });
  it('xo di grup hanya bisa dimainkan oleh pemula game', async () => {
    await inGroup(USER, '.xo');
    await inGroup(USER2, '.xo 1');
    expect(lastText(app)).toMatch(/Bukan Giliranmu/i);
  });
  it('.top di grup menampilkan papan skor dengan nama; di chat pribadi tidak membuka pemain lain', async () => {
    await inGroup(USER, '.quiz');
    await inGroup(USER, `.jawab ${getSession(GROUP).answers[0]}`);
    await inGroup(USER2, '.suit batu');
    await inGroup(USER, '.top');
    expect(lastText(app)).toMatch(/Papan Skor Grup/i);
    expect(lastText(app)).toMatch(/Budi/i);
    await send(app, USER2, '.top', { name: 'Sari' });
    expect(lastText(app)).toMatch(/Skor Pribadimu|belum punya poin/i);
    expect(lastText(app)).not.toMatch(/Budi/i);
  });
  it('sesi kedaluwarsa setelah tidak aktif', async () => {
    await pm('.quiz');
    getSession(USER).lastAt = Date.now() - SESSION_TTL_MS - 1000;
    expect(getSession(USER)).toBeNull();
    await pm('.jawab apa saja');
    expect(lastText(app)).toMatch(/Belum Ada Game/i);
  });
});

describe('privasi skor', () => {
  it('.deletemydata ikut menghapus skor game', async () => {
    await pm('.suit batu');
    const user = app.repos.users.getByNumber(USER);
    app.repos.games.award(USER, user.id, 10);
    expect(app.repos.games.mine(USER, user.id).points).toBeGreaterThan(0);
    app.repos.userData.deleteAll(user.id);
    expect(app.repos.games.mine(USER, user.id).points).toBe(0);
    expect(app.repos.userData.export(user.id).game_scores).toEqual([]);
  });
});

describe('menu game', () => {
  it('.game mencantumkan semua permainan', async () => {
    await pm('.game');
    const t = lastText(app);
    for (const c of ['quiz', 'tebakbendera', 'peribahasa', 'tebakan', 'acakkata', 'mtk', 'tebakangka', 'hangman', 'wordle', 'xo', 'suit', 'truth', 'dare', 'dadu', 'koin', 'pilih', 'hint', 'nyerah', 'top']) {
      expect(t, c).toContain(`.${c}`);
    }
  });
});
