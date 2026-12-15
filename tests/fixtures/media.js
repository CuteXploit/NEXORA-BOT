import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { run } from '../../src/utils/exec.js';

const cache = new Map();
const memo = (k, fn) => {
  if (!cache.has(k)) cache.set(k, fn());
  return cache.get(k);
};
const dir = () => memo('dir', () => fs.mkdtempSync(path.join(os.tmpdir(), 'wabot-fixtures-')));

/** Gambar ber-gradien dengan bentuk dan teks (cukup "ramai" agar uji kompresi bermakna). */
export function svgScene(w = 800, h = 600) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a18"/><stop offset="1" stop-color="#3a1c71"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <circle cx="${w * 0.3}" cy="${h * 0.4}" r="${h * 0.22}" fill="#ffd700"/>
      <rect x="${w * 0.55}" y="${h * 0.2}" width="${w * 0.3}" height="${h * 0.5}" fill="#00c2a8" rx="24"/>
      <text x="${w / 2}" y="${h * 0.9}" font-size="${h * 0.1}" text-anchor="middle" fill="#fff" font-family="DejaVu Sans, sans-serif" font-weight="bold">HALO DUNIA 123</text>
    </svg>`,
  );
}

export const pngImage = (w = 800, h = 600) => sharp(svgScene(w, h)).png().toBuffer();
export const jpegImage = (w = 800, h = 600) => sharp(svgScene(w, h)).jpeg({ quality: 90 }).toBuffer();

/** Foto "berat": derau acak sehingga sulit dikompres (beberapa MB). */
export async function noisyJpeg(w = 2400, h = 1600) {
  const raw = crypto.randomBytes(w * h * 3);
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
}

/** Gambar berisi teks besar dan kontras tinggi untuk uji OCR. */
export async function textImage(text = 'HELLO WORLD 2026') {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="260"><rect width="100%" height="100%" fill="#fff"/><text x="40" y="170" font-size="120" fill="#000" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold">${text}</text></svg>`,
  );
  return sharp(svg).png().toBuffer();
}

/** Video uji (MP4, H.264 + audio) lewat generator sintetis FFmpeg. */
export async function mp4Video({ seconds = 3, size = '320x240', fps = 15 } = {}) {
  return memo(`mp4-${seconds}-${size}-${fps}`, async () => {
    const out = path.join(dir(), `v-${seconds}-${size}.mp4`);
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=${fps}:duration=${seconds}`, '-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out], { timeoutMs: 60000 });
    return fsp.readFile(out);
  });
}

export async function gifImage() {
  return memo('gif', async () => {
    const out = path.join(dir(), 'a.gif');
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=200x200:rate=10:duration=1.5', out], { timeoutMs: 60000 });
    return fsp.readFile(out);
  });
}

/** Voice note: Ogg/Opus mono. */
export async function oggVoice(seconds = 2) {
  return memo(`ogg-${seconds}`, async () => {
    const out = path.join(dir(), 'v.ogg');
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=300:duration=${seconds}`, '-c:a', 'libopus', '-ac', '1', out], { timeoutMs: 30000 });
    return fsp.readFile(out);
  });
}

/** PDF uji (dibuat dengan reportlab, disimpan sebagai fixture agar tidak bergantung pada Python). */
export function pdfWithText() {
  return fs.readFileSync(new URL('./sample.pdf', import.meta.url));
}

/** Stiker animasi uji (WebP animasi 512x512). */
export async function animatedWebpSticker() {
  return memo('anim-webp', async () => {
    const out = path.join(dir(), 's.webp');
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=512x512:rate=10:duration=1', '-c:v', 'libwebp_anim', '-q:v', '40', '-loop', '0', out], { timeoutMs: 60000 });
    return fsp.readFile(out);
  });
}

export async function staticWebpSticker() {
  return sharp(svgScene(512, 512)).webp({ quality: 70 }).toBuffer();
}
