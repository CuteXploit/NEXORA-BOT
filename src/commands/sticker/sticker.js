import sharp from 'sharp';
import { makeStaticSticker, makeAnimatedSticker } from '../../services/sticker/index.js';
import { WA_LIMITS } from '../../config/constants.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'sticker',
  aliases: ['s', 'stiker'],
  category: 'STIKER',
  description: 'Ubah gambar/video/GIF jadi stiker. Opsi: crop (isi penuh), fit (utuh), teks atas | bawah',
  usage: '.sticker [crop|fit] [teks atas | teks bawah]',
  cooldown: 4,
  async run(ctx) {
    const { app } = ctx;
    let args = ctx.rawArgs.trim();
    let mode = 'crop';
    const m = args.match(/^(crop|fit)\b\s*/i);
    if (m) {
      mode = m[1].toLowerCase();
      args = args.slice(m[0].length);
    }
    let top;
    let bottom;
    if (args) {
      const parts = args.split('|');
      top = parts[0]?.trim() || undefined;
      bottom = parts.slice(1).join('|').trim() || undefined;
    }
    const withText = !!(top || bottom);

    const media = await ctx.getMedia({ kinds: ['image', 'video'], maxBytes: 20 * 1024 * 1024 });
    const isVideo = media.kind === 'video';
    const isGif = media.ext === 'gif';
    const isWebp = media.ext === 'webp';

    // WebP: stiker yang sudah jadi dipakai ulang apa adanya bila memenuhi syarat
    if (isWebp && !withText) {
      const meta = await sharp(media.buffer, { animated: true }).metadata();
      const w = meta.width;
      const h = meta.pageHeight || meta.height;
      const limit = media.animated ? WA_LIMITS.stickerAnimatedBytes : WA_LIMITS.stickerStaticBytes;
      if (w === 512 && h === 512 && media.size <= limit) {
        await ctx.sendBuffer('sticker', media.buffer, { ext: 'webp', mime: 'image/webp' });
        return;
      }
    }

    if (isVideo || (isGif && media.size > 0) || (isWebp && media.animated)) {
      if (withText) throw new UserError('Teks pada stiker animasi belum didukung. Kirim gambar biasa untuk stiker bertulisan, atau hapus teksnya.');
      const out = await makeAnimatedSticker(media.buffer, { mode, jobs: app.jobs, timeoutMs: app.env.JOB_TIMEOUT_MS });
      await ctx.sendBuffer('sticker', out.buffer, { ext: 'webp', mime: 'image/webp' });
      return;
    }

    const out = await makeStaticSticker(media.buffer, { mode, top, bottom });
    await ctx.sendBuffer('sticker', out.buffer, { ext: 'webp', mime: 'image/webp' });
  },
};
