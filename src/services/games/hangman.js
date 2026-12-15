export const MAX_LIVES = 6;

export function createHangman(entry) {
  return { word: entry.w, category: entry.c, guessed: new Set(), lives: MAX_LIVES };
}

export const isSolved = (h) => [...h.word].every((c) => h.guessed.has(c));
export const wrongLetters = (h) => [...h.guessed].filter((c) => !h.word.includes(c));

/** @returns {'dup'|'hit'|'miss'} */
export function guessLetter(h, letter) {
  if (h.guessed.has(letter)) return 'dup';
  h.guessed.add(letter);
  if (h.word.includes(letter)) return 'hit';
  h.lives -= 1;
  return 'miss';
}

export function render(h) {
  const word = [...h.word].map((c) => (h.guessed.has(c) ? c.toUpperCase() : '_')).join(' ');
  const hearts = '❤️'.repeat(h.lives) + '🖤'.repeat(MAX_LIVES - h.lives);
  const wrong = wrongLetters(h);
  return `Kata : *${word}*\nKategori : ${h.category}\nNyawa : ${hearts}${wrong.length ? `\nHuruf salah : ${wrong.map((c) => c.toUpperCase()).join(', ')}` : ''}`;
}

/** Buka satu huruf yang belum tertebak (dipakai .hint). */
export function revealOne(h, rand) {
  const left = [...new Set([...h.word])].filter((c) => !h.guessed.has(c));
  if (!left.length) return null;
  const c = left[rand(left.length)];
  h.guessed.add(c);
  return c;
}
