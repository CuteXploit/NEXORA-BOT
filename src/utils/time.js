// Utilitas waktu berbasis zona waktu (tanpa library tambahan, memakai Intl).

const dtfCache = new Map();
function dtf(tz) {
  if (!dtfCache.has(tz)) {
    dtfCache.set(
      tz,
      new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    );
  }
  return dtfCache.get(tz);
}

/** Bagian tanggal/jam di zona tz untuk timestamp ms. */
export function zonedParts(ts, tz) {
  const o = {};
  for (const p of dtf(tz).formatToParts(new Date(ts))) {
    if (p.type !== 'literal') o[p.type] = parseInt(p.value, 10);
  }
  return { year: o.year, month: o.month, day: o.day, hour: o.hour === 24 ? 0 : o.hour, minute: o.minute, second: o.second };
}

export function tzOffsetMs(ts, tz) {
  const p = zonedParts(ts, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** Waktu dinding (y-m-d h:mi di zona tz) -> timestamp UTC ms. */
export function zonedToUtc(year, month, day, hour, minute, tz) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let ts = guess - tzOffsetMs(guess, tz);
  const off2 = tzOffsetMs(ts, tz);
  ts = guess - off2;
  return ts;
}

export function dayKey(ts = Date.now(), tz = 'Asia/Jakarta') {
  const p = zonedParts(ts, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function formatDateTime(ts, tz = 'Asia/Jakarta', lang = 'id') {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', {
    timeZone: tz,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(ts));
}

export function formatDate(ts, tz = 'Asia/Jakarta', lang = 'id') {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', { timeZone: tz, dateStyle: 'full' }).format(new Date(ts));
}

export function formatTime(ts, tz = 'Asia/Jakarta', lang = 'id') {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
    hourCycle: 'h23',
  }).format(new Date(ts));
}

const UNIT_MS = {
  detik: 1000, dtk: 1000, s: 1000,
  menit: 60000, mnt: 60000, m: 60000,
  jam: 3600000, j: 3600000, h: 3600000,
  hari: 86400000, hr: 86400000, d: 86400000,
};

/**
 * Mengurai waktu pengingat di awal teks.
 * Contoh: "10m beli susu", "2 jam rapat", "17:30 minum obat",
 *         "besok 08:00 olahraga", "2026-12-25 09:00 natal".
 * @returns {{dueAt:number, text:string}|null}
 */
export function parseWhen(input, now = Date.now(), tz = 'Asia/Jakarta') {
  const s = String(input ?? '').trim();
  let m;

  if ((m = s.match(/^(\d+)\s*(detik|dtk|menit|mnt|jam|hari|hr|s|m|h|d|j)\b\s*(.*)$/is))) {
    const n = parseInt(m[1], 10);
    const unit = UNIT_MS[m[2].toLowerCase()];
    return { dueAt: now + n * unit, text: m[3].trim() };
  }

  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T]+(\d{1,2})[:.](\d{2})\s*(.*)$/s))) {
    const dueAt = zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], tz);
    if (+m[4] > 23 || +m[5] > 59) return null;
    return { dueAt, text: m[6].trim() };
  }

  if ((m = s.match(/^besok\s+(\d{1,2})[:.](\d{2})\s*(.*)$/is))) {
    if (+m[1] > 23 || +m[2] > 59) return null;
    const p = zonedParts(now + 86400000, tz);
    return { dueAt: zonedToUtc(p.year, p.month, p.day, +m[1], +m[2], tz), text: m[3].trim() };
  }

  if ((m = s.match(/^(\d{1,2})[:.](\d{2})\s*(.*)$/s))) {
    if (+m[1] > 23 || +m[2] > 59) return null;
    const p = zonedParts(now, tz);
    let dueAt = zonedToUtc(p.year, p.month, p.day, +m[1], +m[2], tz);
    if (dueAt <= now + 5000) {
      const t = zonedParts(now + 86400000, tz);
      dueAt = zonedToUtc(t.year, t.month, t.day, +m[1], +m[2], tz);
    }
    return { dueAt, text: m[3].trim() };
  }
  return null;
}
