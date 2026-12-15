// Konversi satuan. Setiap kategori punya satuan dasar; faktor = berapa satuan dasar per 1 satuan itu.
const CATEGORIES = {
  panjang: { base: 'm', units: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, inch: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 } },
  massa: { base: 'g', units: { mg: 0.001, g: 1, kg: 1000, ton: 1e6, oz: 28.349523125, lb: 453.59237 } },
  volume: { base: 'l', units: { ml: 0.001, l: 1, tsp: 0.00492892, tbsp: 0.0147868, cup: 0.236588, floz: 0.0295735, gal: 3.78541 } },
  kecepatan: { base: 'mps', units: { mps: 1, 'm/s': 1, kmh: 0.277778, 'km/h': 0.277778, kph: 0.277778, mph: 0.44704, knot: 0.514444, kn: 0.514444 } },
  data: { base: 'b', units: { b: 1, kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 } },
  waktu: { base: 's', units: { s: 1, detik: 1, min: 60, menit: 60, h: 3600, jam: 3600, d: 86400, hari: 86400, minggu: 604800 } },
  luas: { base: 'm2', units: { m2: 1, km2: 1e6, ha: 10000, acre: 4046.8564224, ft2: 0.09290304 } },
};
const TEMP = new Set(['c', 'f', 'k']);

function findCategory(u) {
  for (const [name, c] of Object.entries(CATEGORIES)) if (u in c.units) return name;
  return null;
}

export function isKnownUnit(u) {
  const x = String(u).toLowerCase();
  return TEMP.has(x) || findCategory(x) !== null;
}

function convertTemp(v, from, to) {
  let c;
  if (from === 'c') c = v;
  else if (from === 'f') c = ((v - 32) * 5) / 9;
  else c = v - 273.15;
  if (to === 'c') return c;
  if (to === 'f') return (c * 9) / 5 + 32;
  return c + 273.15;
}

/** @returns {{value:number, category:string}} atau melempar Error jika satuan tidak cocok */
export function convertUnit(value, fromRaw, toRaw) {
  const from = String(fromRaw).toLowerCase();
  const to = String(toRaw).toLowerCase();
  if (TEMP.has(from) && TEMP.has(to)) return { value: convertTemp(value, from, to), category: 'suhu' };
  const cf = findCategory(from);
  const ct = findCategory(to);
  if (!cf) throw new Error(`satuan "${fromRaw}" tidak dikenal`);
  if (!ct) throw new Error(`satuan "${toRaw}" tidak dikenal`);
  if (cf !== ct) throw new Error(`tidak bisa mengubah ${cf} ke ${ct}`);
  const { units } = CATEGORIES[cf];
  return { value: (value * units[from]) / units[to], category: cf };
}

export function listUnits() {
  return [
    ...Object.entries(CATEGORIES).map(([name, c]) => `${name}: ${Object.keys(c.units).join(', ')}`),
    'suhu: c, f, k',
  ];
}
