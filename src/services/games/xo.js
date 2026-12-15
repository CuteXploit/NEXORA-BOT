export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];

export const newBoard = () => Array(9).fill(null);

export function winner(board) {
  for (const [a, b, c] of LINES) if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  return null;
}
export const isFull = (board) => board.every(Boolean);

/** Bot: menang jika bisa -> blokir -> tengah -> sudut -> sisi. Cukup cerdas tapi masih bisa dikalahkan. */
export function botMove(board, bot, human, rand) {
  const free = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  const find = (who) => {
    for (const i of free) {
      const t = [...board];
      t[i] = who;
      if (winner(t) === who) return i;
    }
    return -1;
  };
  let m = find(bot);
  if (m < 0) m = find(human);
  if (m < 0 && !board[4]) m = 4;
  if (m < 0) {
    const corners = [0, 2, 6, 8].filter((i) => !board[i]);
    if (corners.length) m = corners[rand(corners.length)];
  }
  if (m < 0) m = free[rand(free.length)];
  return m;
}

const KEYCAP = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
const MARK = { X: '❌', O: '⭕' };

export function render(board) {
  const cell = (i) => (board[i] ? MARK[board[i]] : KEYCAP[i]);
  return [0, 3, 6].map((r) => `${cell(r)} ${cell(r + 1)} ${cell(r + 2)}`).join('\n');
}
