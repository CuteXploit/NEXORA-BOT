/** Perkiraan kasar jumlah token (cukup untuk membatasi memori percakapan). */
export function estimateTokens(text) {
  return Math.ceil(String(text ?? '').length / 4);
}

export function truncate(text, max, suffix = '…') {
  const s = String(text ?? '');
  return s.length <= max ? s : s.slice(0, Math.max(0, max - suffix.length)) + suffix;
}

/** Pecah teks panjang menjadi potongan <= max, memotong di baris/spasi bila bisa. */
export function chunkText(text, max = 4000) {
  const s = String(text ?? '');
  if (s.length <= max) return [s];
  const out = [];
  let rest = s;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(' ', max);
    if (cut < max * 0.5) cut = max;
    out.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) out.push(rest);
  return out;
}

export function normalizeSpaces(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** Normalisasi untuk mencocokkan kata berhenti: huruf kecil, tanpa tanda baca. */
export function normalizeWord(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** "500kb", "2mb", "1.5 MB", "300000" -> byte. null jika tidak valid. */
export function parseSize(s) {
  const m = String(s ?? '')
    .trim()
    .toLowerCase()
    .match(/^(\d+(?:[.,]\d+)?)\s*(b|kb|k|mb|m|gb|g)?$/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  const mult = { b: 1, k: 1024, kb: 1024, m: 1048576, mb: 1048576, g: 1073741824, gb: 1073741824 }[m[2] || 'b'];
  return Math.round(v * mult);
}

export function formatDuration(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts = [];
  if (d) parts.push(`${d} hari`);
  if (h) parts.push(`${h} jam`);
  if (m) parts.push(`${m} menit`);
  if (!parts.length || sec) parts.push(`${sec} detik`);
  return parts.join(' ');
}
