/** Nomor WhatsApp disimpan sebagai angka saja, tanpa "+" atau spasi. */
export function normalizeNumber(input) {
  if (input == null) return '';
  let n = String(input).replace(/\D/g, '');
  if (n.startsWith('0')) n = '62' + n.slice(1); // 0812... -> 62812...
  return n;
}

export function isValidNumber(n) {
  return /^\d{8,15}$/.test(n);
}

/** 628123456789 -> 6281****789 (untuk log dan pesan ke admin). */
export function maskNumber(n) {
  const s = String(n ?? '');
  if (s.length <= 7) return '***';
  return `${s.slice(0, 4)}****${s.slice(-3)}`;
}
