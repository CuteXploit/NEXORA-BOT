import sharp from 'sharp';
import { UserError } from '../../utils/errors.js';

const MAX_DIM = 8000;
sharp.cache(false);

/** Metadata gambar. */
export async function imageInfo(buffer) {
  const m = await sharp(buffer, { animated: true }).metadata();
  return {
    format: m.format,
    width: m.width,
    height: m.pageHeight || m.height,
    frames: m.pages || 1,
    hasAlpha: !!m.hasAlpha,
    space: m.space,
    density: m.density,
    orientation: m.orientation,
  };
}

/**
 * Kompres gambar ke <= targetBytes: turunkan kualitas bertahap, lalu kecilkan dimensi.
 * @returns {{buffer:Buffer, ext:string, quality:number, width:number, height:number}}
 */
export async function compressImage(buffer, { targetBytes = 1024 * 1024 } = {}) {
  const meta = await sharp(buffer).metadata();
  const alpha = !!meta.hasAlpha;
  const qualities = [85, 75, 65, 55, 45, 35, 25];
  const scales = [1, 0.85, 0.7, 0.55, 0.4];
  for (const scale of scales) {
    for (const quality of qualities) {
      let img = sharp(buffer).rotate();
      const w = Math.round((meta.width || 0) * scale);
      if (scale < 1 && w > 0) img = img.resize({ width: w });
      img = alpha ? img.webp({ quality }) : img.jpeg({ quality, mozjpeg: true });
      const { data, info } = await img.toBuffer({ resolveWithObject: true });
      if (data.length <= targetBytes) return { buffer: data, ext: alpha ? 'webp' : 'jpg', quality, width: info.width, height: info.height };
    }
  }
  throw new UserError('Gambar tidak bisa dikompres sampai ukuran target. Coba target yang lebih besar, contoh *.compress 2mb*.');
}

/** Spesifikasi ukuran: "800x600", "800" (lebar), "x600" (tinggi), "50%", "800x600!" (paksa persis). */
export function parseResizeSpec(spec) {
  const s = String(spec ?? '').trim().toLowerCase();
  let m;
  if ((m = s.match(/^(\d{1,3})%$/))) {
    const pct = parseInt(m[1], 10);
    if (pct < 1 || pct > 400) throw new UserError('Persentase harus antara 1% dan 400%.');
    return { percent: pct };
  }
  if ((m = s.match(/^(\d{1,5})?x(\d{1,5})?(!)?$/)) && (m[1] || m[2])) {
    return { width: m[1] ? parseInt(m[1], 10) : undefined, height: m[2] ? parseInt(m[2], 10) : undefined, force: !!m[3] };
  }
  if ((m = s.match(/^(\d{1,5})$/))) return { width: parseInt(m[1], 10) };
  throw new UserError('Format ukuran tidak dikenali. Contoh: *.resize 800x600*, *.resize 800*, *.resize 50%*');
}

export async function resizeImage(buffer, spec) {
  const meta = await sharp(buffer).metadata();
  let opt;
  if (spec.percent) {
    opt = { width: Math.max(1, Math.round((meta.width * spec.percent) / 100)) };
  } else {
    opt = { width: spec.width, height: spec.height, fit: spec.force ? 'fill' : 'inside', withoutEnlargement: false };
  }
  if ((opt.width || 0) > MAX_DIM || (opt.height || 0) > MAX_DIM) throw new UserError(`Ukuran maksimal ${MAX_DIM}px per sisi.`);
  const fmt = ['jpeg', 'png', 'webp'].includes(meta.format) ? meta.format : 'png';
  const out = await sharp(buffer).rotate().resize(opt).toFormat(fmt).toBuffer({ resolveWithObject: true });
  return { buffer: out.data, ext: fmt === 'jpeg' ? 'jpg' : fmt, width: out.info.width, height: out.info.height };
}

const IMAGE_FORMATS = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', avif: 'avif' };
export const imageFormats = () => Object.keys(IMAGE_FORMATS);

export async function convertImage(buffer, target) {
  const fmt = IMAGE_FORMATS[String(target).toLowerCase()];
  if (!fmt) throw new UserError(`Format gambar "${target}" tidak didukung. Pilihan: jpg, png, webp, gif, avif.`);
  let img = sharp(buffer, { animated: fmt === 'gif' || fmt === 'webp' }).rotate();
  if (fmt === 'jpeg') img = img.flatten({ background: '#ffffff' }); // JPEG tak punya transparansi
  const out = await img.toFormat(fmt, fmt === 'jpeg' ? { quality: 90 } : {}).toBuffer();
  return { buffer: out, ext: fmt === 'jpeg' ? 'jpg' : fmt };
}
