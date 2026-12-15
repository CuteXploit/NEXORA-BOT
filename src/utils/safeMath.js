// Parser ekspresi matematika yang aman: tanpa eval, tanpa Function, hanya
// angka, operator, kurung, konstanta, dan daftar fungsi yang diizinkan.

const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, ln: Math.log, log: Math.log10,
  log2: Math.log2, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  min: Math.min, max: Math.max, pow: Math.pow, mod: (a, b) => a % b,
  fact: (n) => {
    if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('fact hanya untuk bilangan bulat 0-170');
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  },
};
const CONSTS = { pi: Math.PI, e: Math.E };

const MAX_LEN = 200;
const MAX_DEPTH = 40;

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = src.slice(i).match(/^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/);
      if (!m) throw new Error('angka tidak valid');
      tokens.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      const m = src.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      tokens.push({ t: 'id', v: m[0].toLowerCase() });
      i += m[0].length;
      continue;
    }
    if ('+-*/^%(),×÷'.includes(c)) {
      tokens.push({ t: 'op', v: c === '×' ? '*' : c === '÷' ? '/' : c });
      i++;
      continue;
    }
    throw new Error(`karakter tidak diizinkan: "${c}"`);
  }
  return tokens;
}

export function evaluate(expression) {
  const src = String(expression ?? '').replace(/,(?=\d{3}\b)/g, '').trim();
  if (!src) throw new Error('ekspresi kosong');
  if (src.length > MAX_LEN) throw new Error('ekspresi terlalu panjang');
  const tokens = tokenize(src.replace(/\*\*/g, '^'));
  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;

  function parseExpr() {
    let v = parseTerm();
    while (isOp('+') || isOp('-')) {
      const op = next().v;
      const r = parseTerm();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  function parseTerm() {
    let v = parseUnary();
    while (isOp('*') || isOp('/') || isOp('%')) {
      const op = next().v;
      const r = parseUnary();
      if ((op === '/' || op === '%') && r === 0) throw new Error('pembagian dengan nol');
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }
  function parseUnary() {
    if (isOp('-')) { next(); return -parseUnary(); }
    if (isOp('+')) { next(); return parseUnary(); }
    return parsePow();
  }
  function parsePow() {
    const base = parsePrimary();
    if (isOp('^')) {
      next();
      const exp = parseUnary(); // asosiatif kanan
      if (Math.abs(exp) > 10000) throw new Error('pangkat terlalu besar');
      return Math.pow(base, exp);
    }
    return base;
  }
  function parsePrimary() {
    const tk = next();
    if (!tk) throw new Error('ekspresi tidak lengkap');
    if (tk.t === 'num') return tk.v;
    if (tk.t === 'id') {
      if (isOp('(')) {
        const fn = FUNCS[tk.v];
        if (!fn) throw new Error(`fungsi tidak dikenal: ${tk.v}`);
        next();
        const args = [];
        if (!isOp(')')) {
          do { args.push(parseExpr()); } while (isOp(',') && next());
        }
        if (!isOp(')')) throw new Error('kurung tutup hilang');
        next();
        return fn(...args);
      }
      if (tk.v in CONSTS) return CONSTS[tk.v];
      throw new Error(`nama tidak dikenal: ${tk.v}`);
    }
    if (tk.v === '(') {
      if (++depth > MAX_DEPTH) throw new Error('kurung terlalu dalam');
      const v = parseExpr();
      if (!isOp(')')) throw new Error('kurung tutup hilang');
      next();
      depth--;
      return v;
    }
    throw new Error(`token tidak terduga: "${tk.v}"`);
  }

  const result = parseExpr();
  if (pos < tokens.length) throw new Error(`token tidak terduga: "${tokens[pos].v}"`);
  if (!Number.isFinite(result)) throw new Error('hasil bukan bilangan terhingga');
  return result;
}

export function formatNumber(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const s = Number(n.toPrecision(12)).toString();
  return s;
}
