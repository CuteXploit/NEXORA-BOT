export const WORDLE_LENGTH = 5;
export const WORDLE_TRIES = 6;

/** 'g' tepat, 'y' ada tapi salah posisi, 'b' tidak ada (menangani huruf ganda seperti Wordle asli). */
export function scoreGuess(guess, answer) {
  const res = Array(guess.length).fill('b');
  const left = {};
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === answer[i]) res[i] = 'g';
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (res[i] === 'g') continue;
    if (left[guess[i]] > 0) {
      res[i] = 'y';
      left[guess[i]]--;
    }
  }
  return res;
}

const EMOJI = { g: '🟩', y: '🟨', b: '⬛' };
export const renderRow = (guess, score) => `${score.map((s) => EMOJI[s]).join('')}  ${guess.toUpperCase()}`;
