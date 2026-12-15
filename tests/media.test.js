import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import sharp from 'sharp';
import { makeApp, cleanup, send, mediaMsg, msg, registerMedia, texts, lastText, USER, USER2 } from './helpers.js';
import { pngImage, jpegImage, noisyJpeg, mp4Video, gifImage, animatedWebpSticker, staticWebpSticker, oggVoice, textImage } from './fixtures/media.js';
import { run } from '../src/utils/exec.js';
import { detectType } from '../src/utils/magic.js';

const hasFfmpeg = await run('ffmpeg', ['-version']).then(() => true, () => false);
const d = hasFfmpeg ? describe : describe.skip;

let app;
beforeAll(async () => {
  app = await makeApp({ env: { OCR_LANGS: 'eng', OCR_LANG_PATH: '/usr/share/tesseract-ocr/5/tessdata' } });
  app.cooldowns.take = () => 0; // cooldown diuji terpisah
  await send(app, USER, '.start');
});
afterAll(async () => {
  await app.ocr?.terminate?.();
  cleanup(app);
});
beforeEach(() => app.adapter.clear());

const files = () => app.adapter.sent.filter((s) => s.savedPath);
const lastFile = () => files().at(-1);
let n = 0;
const mid = () => `MEDIA-${++n}`;

d('stiker', () => {
  it('gambar → stiker statis WebP 512x512 ≤ 100 KB', async () => {
    const id = registerMedia(app, mid(), await pngImage(1000, 700), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.sticker', { mime: 'image/png' }));
    const f = lastFile();
    expect(f, texts(app).join('|')).toBeTruthy();
    expect(f.message.type).toBe('sticker');
    const meta = await sharp(f.savedPath).metadata();
    expect([meta.width, meta.height]).toEqual([512, 512]);
    expect(meta.format).toBe('webp');
    expect(f.size).toBeLessThanOrEqual(100 * 1024);
  });

  it('foto berderau (sulit dikompres) tetap ≤ 100 KB', async () => {
    const id = registerMedia(app, mid(), await noisyJpeg(1200, 1200), 'image/jpeg');
    await send(app, USER, mediaMsg(USER, 'image', id, '.s fit', { mime: 'image/jpeg' }));
    const f = lastFile();
    expect(f, texts(app).join('|')).toBeTruthy();
    expect(f.size).toBeLessThanOrEqual(100 * 1024);
  });

  it('teks atas | bawah pada stiker statis', async () => {
    const id = registerMedia(app, mid(), await jpegImage(600, 600), 'image/jpeg');
    await send(app, USER, mediaMsg(USER, 'image', id, '.sticker HALO | DUNIA', { mime: 'image/jpeg' }));
    expect(lastFile()?.size).toBeLessThanOrEqual(100 * 1024);
  });

  it('video pendek → stiker animasi ≤ 500 KB, 512x512', async () => {
    const id = registerMedia(app, mid(), await mp4Video({ seconds: 4, size: '640x360' }), 'video/mp4');
    await send(app, USER, mediaMsg(USER, 'video', id, '.sticker', { mime: 'video/mp4' }));
    const f = lastFile();
    expect(f, texts(app).join('|')).toBeTruthy();
    expect(f.size).toBeLessThanOrEqual(500 * 1024);
    const buf = fs.readFileSync(f.savedPath);
    expect(detectType(buf)).toMatchObject({ ext: 'webp', animated: true });
    const meta = await sharp(buf, { animated: true }).metadata();
    expect(meta.width).toBe(512);
  }, 60000);

  it('GIF → stiker animasi', async () => {
    const id = registerMedia(app, mid(), await gifImage(), 'image/gif');
    await send(app, USER, mediaMsg(USER, 'image', id, '.sticker', { mime: 'image/gif' }));
    expect(lastFile()?.size, texts(app).join('|')).toBeLessThanOrEqual(500 * 1024);
  }, 60000);

  it('tanpa media → pesan petunjuk, bukan error', async () => {
    await send(app, USER2, '.start');
    app.adapter.clear();
    await send(app, USER2, '.sticker'); // pengguna baru tanpa media apa pun
    expect(lastText(app)).toMatch(/gambar|video|balas|kirim/i);
  });

  it('file palsu (ekstensi gambar tapi isi acak) ditolak', async () => {
    const junk = Buffer.from(Array.from({ length: 200 }, (_, i) => (i * 91 + 7) % 256));
    const id = registerMedia(app, mid(), junk, 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.sticker', { mime: 'image/png' }));
    expect(files()).toHaveLength(0);
    expect(lastText(app)).toMatch(/format|tidak|didukung|valid/i);
  });
});

d('konversi stiker', () => {
  it('toimg: stiker statis → PNG', async () => {
    const id = registerMedia(app, mid(), await staticWebpSticker(), 'image/webp');
    await send(app, USER, mediaMsg(USER, 'sticker', id, '', { mime: 'image/webp', animated: false }));
    app.adapter.clear();
    await send(app, USER, '.toimg'); // memakai media terbaru pengguna (≤10 menit)
    const f = lastFile();
    if (!f) throw new Error(`tidak ada file; balasan: ${texts(app).join(' | ')}`);
    expect(detectType(fs.readFileSync(f.savedPath)).ext).toBe('png');
  });

  it('tovideo: stiker animasi → MP4', async () => {
    const id = registerMedia(app, mid(), await animatedWebpSticker(), 'image/webp');
    await send(app, USER, mediaMsg(USER, 'sticker', id, '', { mime: 'image/webp', animated: true }));
    app.adapter.clear();
    await send(app, USER, '.tovideo');
    const f = lastFile();
    if (!f) throw new Error(`tidak ada file; balasan: ${texts(app).join(' | ')}`);
    expect(detectType(fs.readFileSync(f.savedPath)).kind).toBe('video');
  }, 60000);
});

d('media: kompres, ubah ukuran, format, info, audio, qr', () => {
  it('compress gambar besar mencapai target ukuran', async () => {
    const src = await noisyJpeg(2000, 1400);
    const id = registerMedia(app, mid(), src, 'image/jpeg');
    await send(app, USER, mediaMsg(USER, 'image', id, '.compress 300kb', { mime: 'image/jpeg' }));
    const f = lastFile();
    if (!f) throw new Error(`tidak ada file; balasan: ${texts(app).join(' | ')}`);
    expect(f.size).toBeLessThan(src.length);
    expect(f.size).toBeLessThanOrEqual(300 * 1024 * 1.05);
  }, 60000);

  it('resize gambar ke 400x300', async () => {
    const id = registerMedia(app, mid(), await pngImage(800, 600), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.resize 400x300', { mime: 'image/png' }));
    const f = lastFile();
    if (!f) throw new Error(`tidak ada file; balasan: ${texts(app).join(' | ')}`);
    const m = await sharp(f.savedPath).metadata();
    expect([m.width, m.height]).toEqual([400, 300]);
  });

  it('resize menolak ukuran tak masuk akal', async () => {
    const id = registerMedia(app, mid(), await pngImage(100, 100), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.resize 99999x99999', { mime: 'image/png' }));
    expect(files()).toHaveLength(0);
    expect(lastText(app)).toMatch(/ukuran|maks|batas|tidak/i);
  });

  it('format: png → webp dan jpg', async () => {
    const id = registerMedia(app, mid(), await pngImage(300, 300), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.format webp', { mime: 'image/png' }));
    expect(detectType(fs.readFileSync(lastFile().savedPath)).ext).toBe('webp');
    app.adapter.clear();
    await send(app, USER, mediaMsg(USER, 'image', id, '.format jpg', { mime: 'image/png' }));
    expect(detectType(fs.readFileSync(lastFile().savedPath)).ext).toBe('jpg');
  });

  it('format: video → mp3 dan audio → wav', async () => {
    const vid = registerMedia(app, mid(), await mp4Video({ seconds: 2 }), 'video/mp4');
    await send(app, USER, mediaMsg(USER, 'video', vid, '.format mp3', { mime: 'video/mp4' }));
    expect(detectType(fs.readFileSync(lastFile().savedPath)).kind).toBe('audio');
    app.adapter.clear();
    const aud = registerMedia(app, mid(), await oggVoice(1), 'audio/ogg');
    await send(app, USER, mediaMsg(USER, 'audio', aud, '.format wav', { mime: 'audio/ogg' }));
    expect(detectType(fs.readFileSync(lastFile().savedPath)).ext).toBe('wav');
  }, 60000);

  it('format tidak dikenal ditolak dengan pesan jelas', async () => {
    const id = registerMedia(app, mid(), await pngImage(50, 50), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.format exe', { mime: 'image/png' }));
    expect(files()).toHaveLength(0);
    expect(lastText(app)).toMatch(/format/i);
  });

  it('mediainfo menampilkan dimensi gambar dan durasi video', async () => {
    const img = registerMedia(app, mid(), await pngImage(640, 480), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', img, '.mediainfo', { mime: 'image/png' }));
    expect(lastText(app)).toMatch(/640/);
    app.adapter.clear();
    const vid = registerMedia(app, mid(), await mp4Video({ seconds: 3 }), 'video/mp4');
    await send(app, USER, mediaMsg(USER, 'video', vid, '.mediainfo', { mime: 'video/mp4' }));
    expect(lastText(app)).toMatch(/320|durasi|3/i);
  }, 60000);

  it('toaudio: video → audio', async () => {
    const vid = registerMedia(app, mid(), await mp4Video({ seconds: 2 }), 'video/mp4');
    await send(app, USER, mediaMsg(USER, 'video', vid, '.toaudio', { mime: 'video/mp4' }));
    expect(detectType(fs.readFileSync(lastFile().savedPath)).kind).toBe('audio');
  }, 60000);

  it('qr menghasilkan PNG yang valid', async () => {
    await send(app, USER, '.qr https://contoh.id/halo');
    const f = lastFile();
    expect(f.message.type).toBe('image');
    expect(detectType(fs.readFileSync(f.savedPath)).ext).toBe('png');
  });

  it('ocr membaca teks pada gambar (tesseract.js lokal)', async () => {
    const id = registerMedia(app, mid(), await textImage('HELLO WORLD'), 'image/png');
    await send(app, USER, mediaMsg(USER, 'image', id, '.ocr', { mime: 'image/png' }));
    await new Promise((r) => setTimeout(r, 0));
    const out = texts(app).join(' ');
    // OCR butuh data bahasa; di lingkungan tanpa internet ini bisa gagal dengan pesan yang jelas
    expect(out).toMatch(/HELLO/i);
  }, 120000);
});

describe('mediainfo PDF', () => {
  it('menampilkan jumlah halaman', async () => {
    const { pdfWithText } = await import('./fixtures/media.js');
    const id = registerMedia(app, mid(), pdfWithText(), 'application/pdf');
    await send(app, USER, mediaMsg(USER, 'document', id, '.mediainfo', { mime: 'application/pdf', filename: 'a.pdf' }));
    expect(lastText(app)).toMatch(/Halaman: 1/);
  });
});
