import crypto from 'node:crypto';
import { chatCard } from '../../utils/chatDesign.js';
import { maskNumber } from '../../utils/phone.js';

/**
 * Mesin game bersama: satu sesi aktif per chat (grup atau chat pribadi), disimpan di memori
 * dan otomatis kedaluwarsa. Sesi hilang saat bot restart; itu disengaja (game hanya hiburan).
 */
export const SESSION_TTL_MS = 15 * 60 * 1000;

export const POINTS = Object.freeze({
  quiz: 10, acak: 10, bendera: 10, peribahasa: 10, tebakan: 10, wordle: 20, hangman: 15,
  mtk: { mudah: 5, sedang: 10, sulit: 20 },
  angka: { mudah: 5, sedang: 10, sulit: 20 },
  xo: { menang: 15, seri: 5 }, suit: 2,
});

const sessions = new Map();
const recentPicks = new Map();

export const rnd = (n) => crypto.randomInt(n);
export const pick = (arr) => arr[rnd(arr.length)];
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Samakan huruf besar/kecil, aksen, titik, dan tanda baca agar "W.R. Supratman" = "wr supratman". */
export function normalize(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.'’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const chatKeyOf = (ctx) => ctx.msg.chatId || ctx.user.number;
export const displayName = (ctx) => ctx.msg.name || ctx.user.name || maskNumber(ctx.user.number);

export function getSession(key, now = Date.now()) {
  const s = sessions.get(key);
  if (!s) return null;
  if (now - s.lastAt > SESSION_TTL_MS) {
    sessions.delete(key);
    return null;
  }
  return s;
}
export const touch = (s) => {
  s.lastAt = Date.now();
};
export const endSession = (key) => sessions.delete(key);
export const activeSessionCount = () => sessions.size;

function prune(now = Date.now()) {
  for (const [k, s] of sessions) if (now - s.lastAt > SESSION_TTL_MS) sessions.delete(k);
}

/**
 * Mulai sesi baru. Di grup, game yang sedang berjalan tidak boleh ditimpa anggota lain;
 * di chat pribadi game lama langsung diganti.
 */
export function tryStart(ctx, session) {
  const key = chatKeyOf(ctx);
  const prefix = ctx.env.COMMAND_PREFIX;
  const current = getSession(key);
  if (current && ctx.msg.isGroup) {
    ctx.reply(
      chatCard('Game Sedang Berjalan', `Masih ada game *${current.title}* di sini.\n\nLanjutkan: ${current.howTo}\nAtau hentikan dengan *${prefix}nyerah*.`, { icon: '⏳' }),
    );
    return false;
  }
  prune();
  const now = Date.now();
  sessions.set(key, { ...session, key, startedAt: now, lastAt: now, starterId: ctx.user.id });
  return true;
}

/** Pilih butir soal acak, hindari yang baru saja keluar di chat yang sama. */
export function pickFresh(key, game, bank) {
  const id = `${key}|${game}`;
  const seen = recentPicks.get(id) ?? [];
  const keep = Math.min(10, Math.floor(bank.length / 2));
  let idx;
  let guard = 0;
  do idx = rnd(bank.length);
  while (seen.includes(idx) && ++guard < 50);
  recentPicks.set(id, [...seen, idx].slice(-keep || -1));
  return bank[idx];
}

/** Tambah poin untuk pemenang; mengembalikan baris teks ringkasan poin. */
export function award(ctx, points) {
  const total = ctx.app.repos.games.award(chatKeyOf(ctx), ctx.user.id, points);
  return `⭐ +${points} poin • total di chat ini: *${total.points}* (${total.wins} kemenangan)`;
}

/** "jakarta" level 1 -> "J _ _ _ _ _ _"; level 2 membuka sekitar separuh huruf. */
export function maskPattern(text, level = 1) {
  const chars = [...String(text)];
  const idxs = chars.map((c, i) => (/[\p{L}\p{N}]/u.test(c) ? i : -1)).filter((i) => i >= 0);
  const reveal = new Set([idxs[0]]);
  if (level >= 2) idxs.forEach((i, n) => n % 2 === 0 && reveal.add(i));
  return chars.map((c, i) => (idxs.includes(i) && !reveal.has(i) ? '_' : c === ' ' ? '  ' : c)).join(' ');
}

/** Mulai game bergaya "pertanyaan → jawab dengan .jawab". */
export function startAnswerGame(ctx, { game, title, icon, prompt, answers, reveal, points, again }) {
  const prefix = ctx.env.COMMAND_PREFIX;
  const ok = tryStart(ctx, {
    kind: 'answer', game, title, answers: answers.map(normalize), reveal, points, hints: 0, again,
    howTo: `*${prefix}jawab <jawaban>*`,
  });
  if (!ok) return false;
  ctx.reply(
    chatCard(
      title,
      `${prompt}\n\n✍️ Jawab : *${prefix}jawab <jawaban>*\n💡 Bantuan : *${prefix}hint*   🏳️ Menyerah : *${prefix}nyerah*\n⭐ Hadiah : ${points} poin\n👥 Siapa cepat, dia dapat!`,
      { icon },
    ),
  );
  return true;
}
