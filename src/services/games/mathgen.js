export const LEVELS = ['mudah', 'sedang', 'sulit'];

/** Soal hitungan bilangan bulat dengan jawaban pasti. rand(n) -> 0..n-1. */
export function makeMath(level, rand) {
  const between = (a, b) => a + rand(b - a + 1);
  let text;
  let value;
  if (level === 'mudah') {
    const t = rand(3);
    if (t === 0) { const a = between(2, 50); const b = between(2, 50); text = `${a} + ${b}`; value = a + b; }
    else if (t === 1) { const a = between(20, 99); const b = between(2, a); text = `${a} − ${b}`; value = a - b; }
    else { const a = between(2, 9); const b = between(2, 9); text = `${a} × ${b}`; value = a * b; }
  } else if (level === 'sedang') {
    const t = rand(4);
    if (t === 0) { const a = between(100, 500); const b = between(100, 500); text = `${a} + ${b}`; value = a + b; }
    else if (t === 1) { const a = between(300, 999); const b = between(50, 299); text = `${a} − ${b}`; value = a - b; }
    else if (t === 2) { const a = between(11, 25); const b = between(3, 9); text = `${a} × ${b}`; value = a * b; }
    else { const b = between(3, 12); const v = between(5, 30); text = `${b * v} ÷ ${b}`; value = v; }
  } else {
    const t = rand(3);
    if (t === 0) { const a = between(12, 30); const b = between(6, 15); const c = between(10, 99); text = `${a} × ${b} + ${c}`; value = a * b + c; }
    else if (t === 1) { const a = between(5, 40); const b = between(5, 40); const c = between(3, 12); text = `(${a} + ${b}) × ${c}`; value = (a + b) * c; }
    else { const a = between(100, 999); const b = between(100, 999); const c = between(10, 99); text = `${a} + ${b} − ${c}`; value = a + b - c; }
  }
  return { text, value };
}
