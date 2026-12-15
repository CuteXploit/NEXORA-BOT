import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { WA_LIMITS } from '../../config/constants.js';
import { UserError } from '../../utils/errors.js';
import { run } from '../../utils/exec.js';
import { withTempDir } from '../../utils/tempfiles.js';
import { detectType } from '../../utils/magic.js';

const S = WA_LIMITS.stickerSize;
const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Bagi teks menjadi maksimal 2 baris di sekitar spasi terdekat dengan tengah. */
function wrapLines(text) {
  const t = text.trim().toUpperCase();
  if (t.length <= 16 || !t.includes(' ')) return [t];
  const mid = t.length / 2;
  let best = -1;
  for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return [t.slice(0, best).trim(), t.slice(best + 1).trim()];
}

/** SVG teks gaya meme (putih dengan garis tepi hitam), atas dan/atau bawah. */
export function memeTextSvg(top, bottom) {
  const parts = [];
  const draw = (lines, position) => {
    const longest = Math.max(...lines.map((l) => l.length));
    const fs = Math.max(28, Math.min(64, Math.floor(470 / (longest * 0.64))));
    lines.forEach((line, i) => {
      const y = position === 'top' ? fs + 14 + i * (fs + 4) : S - 22 - (lines.length - 1 - i) * (fs + 4);
      const attrs = `x="${S / 2}" y="${y}" font-size="${fs}" text-anchor="middle" font-family="Impact, 'DejaVu Sans', 'Liberation Sans', Arial, sans-serif" font-weight="900"`;
      parts.push(`<text ${attrs} fill="none" stroke="#000" stroke-width="${Math.round(fs / 5)}" stroke-linejoin="round">${escapeXml(line)}</text>`);
      parts.push(`<text ${attrs} fill="#fff">${escapeXml(line)}</text>`);
    });
  };
  if (top) draw(wrapLines(top.slice(0, 60)), 'top');
  if (bottom) draw(wrapLines(bottom.slice(0, 60)), 'bottom');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${parts.join('')}</svg>`);
}

/**
 * Stiker statis WebP 512x512 <= 100 KB.
 * @param {{mode?:'crop'|'fit', top?:string, bottom?:string}} opts
 */
export async function makeStaticSticker(buffer, { mode = 'crop', top, bottom } = {}) {
  let img = sharp(buffer, { animated: false }).rotate();
  img =
    mode === 'fit'
      ? img.resize(S, S, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      : img.resize(S, S, { fit: 'cover', position: 'attention' });
  img = img.ensureAlpha();
  let base = await img.png().toBuffer();
  if (top || bottom) base = await sharp(base).composite([{ input: memeTextSvg(top, bottom) }]).png().toBuffer();

  for (const quality of [85, 75, 65, 55, 45, 35, 25, 15, 8]) {
    const out = await sharp(base).webp({ quality, alphaQuality: Math.min(quality + 10, 100), effort: 4, smartSubsample: true }).toBuffer();
    if (out.length <= WA_LIMITS.stickerStaticBytes) return { buffer: out, quality, size: out.length };
  }
  throw new UserError('Gambar terlalu kompleks untuk dijadikan stiker di bawah 100 KB. Coba gambar yang lebih sederhana.');
}

const ANIM_ATTEMPTS = [
  { fps: 15, q: 60 }, { fps: 12, q: 50 }, { fps: 10, q: 40 },
  { fps: 8, q: 30 }, { fps: 8, q: 20 }, { fps: 6, q: 12 }, { fps: 5, q: 8 },
];

/**
 * Stiker animasi dari video/GIF: maksimal 6 detik, WebP animasi 512x512,
 * dikompres bertahap sampai <= 500 KB.
 */
export async function makeAnimatedSticker(inputBuffer, { mode = 'crop', jobs, timeoutMs = 90000 } = {}) {
  const det = detectType(inputBuffer);
  return jobs.run(() =>
    withTempDir(async (dir) => {
      const inFile = path.join(dir, `in.${det.ext || 'bin'}`);
      const outFile = path.join(dir, 'out.webp');
      await fsp.writeFile(inFile, inputBuffer);
      const vfBase =
        mode === 'fit'
          ? `scale=${S}:${S}:force_original_aspect_ratio=decrease,format=rgba,pad=${S}:${S}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`
          : `scale=${S}:${S}:force_original_aspect_ratio=increase,crop=${S}:${S},format=rgba`;
      for (const { fps, q } of ANIM_ATTEMPTS) {
        await run(
          'ffmpeg',
          ['-hide_banner', '-loglevel', 'error', '-y', '-t', String(WA_LIMITS.stickerMaxSeconds), '-i', inFile,
            '-vf', `fps=${fps},${vfBase}`, '-an', '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', String(q),
            '-compression_level', '6', '-loop', '0', outFile],
          { timeoutMs },
        );
        const out = await fsp.readFile(outFile);
        if (out.length <= WA_LIMITS.stickerAnimatedBytes) return { buffer: out, size: out.length, fps, quality: q };
      }
      throw new UserError('Video terlalu kompleks untuk dijadikan stiker animasi di bawah 500 KB. Coba klip yang lebih pendek atau lebih sederhana.');
    }),
  );
}

/** Stiker -> PNG (frame pertama jika animasi). */
export async function stickerToPng(buffer) {
  return sharp(buffer, { animated: false }).png().toBuffer();
}

export async function isAnimatedWebp(buffer) {
  const det = detectType(buffer);
  if (det.ext !== 'webp') return false;
  const meta = await sharp(buffer, { animated: true }).metadata();
  return (meta.pages || 1) > 1;
}

/** Stiker animasi (WebP) -> MP4. Dekoder WebP animasi FFmpeg tidak tersedia, jadi frame diekstrak lewat Sharp. */
export async function animatedStickerToMp4(buffer, { jobs, timeoutMs = 90000 } = {}) {
  const meta = await sharp(buffer, { animated: true }).metadata();
  const pages = meta.pages || 1;
  if (pages <= 1) throw new UserError('Stiker ini statis. Pakai *.toimg* untuk mengubahnya menjadi gambar.');
  const delays = meta.delay || [];
  const avgDelay = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : 100;
  const fps = Math.min(30, Math.max(1, Math.round(1000 / Math.max(avgDelay, 20))));
  return jobs.run(() =>
    withTempDir(async (dir) => {
      for (let i = 0; i < pages; i++) {
        const frame = await sharp(buffer, { page: i })
          .flatten({ background: '#ffffff' })
          .png()
          .toBuffer();
        await fsp.writeFile(path.join(dir, `f${String(i).padStart(4, '0')}.png`), frame);
      }
      const out = path.join(dir, 'out.mp4');
      await run(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps), '-stream_loop', '2', '-i', path.join(dir, 'f%04d.png'),
          '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
          '-movflags', '+faststart', out],
        { timeoutMs },
      );
      return { buffer: await fsp.readFile(out), frames: pages, fps };
    }),
  );
}
