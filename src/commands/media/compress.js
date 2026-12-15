import fsp from 'node:fs/promises';
import path from 'node:path';
import { compressImage } from '../../services/multimedia/image.js';
import { withTempDir } from '../../utils/tempfiles.js';
import { formatBytes, parseSize } from '../../utils/text.js';
import { UserError } from '../../utils/errors.js';
import { WA_LIMITS } from '../../config/constants.js';

export default {
  name: 'compress',
  aliases: ['kompres'],
  category: 'MEDIA',
  description: 'Kompres gambar atau video (opsional target ukuran, mis. 500kb atau 8mb)',
  usage: '.compress [ukuran target]',
  cooldown: 8,
  async run(ctx) {
    const media = await ctx.getMedia({ kinds: ['image', 'video'] });
    const targetArg = ctx.args[0] ? parseSize(ctx.args[0]) : null;
    if (ctx.args[0] && !targetArg) throw new UserError('Ukuran target tidak valid. Contoh: *.compress 500kb* atau *.compress 8mb*');

    if (media.kind === 'image') {
      const target = Math.min(targetArg ?? 1024 * 1024, WA_LIMITS.imageBytes);
      if (media.size <= target && !targetArg) {
        ctx.reply(`Gambar sudah kecil (${formatBytes(media.size)}), tidak perlu dikompres. Beri target lebih kecil, mis. *.compress 200kb*.`);
        return;
      }
      const out = await ctx.app.jobs.run(() => compressImage(media.buffer, { targetBytes: target }));
      const asImage = out.ext === 'jpg';
      await ctx.sendBuffer(asImage ? 'image' : 'document', out.buffer, {
        ext: out.ext,
        mime: asImage ? 'image/jpeg' : 'image/webp',
        filename: `kompres.${out.ext}`,
        caption: `${formatBytes(media.size)} → ${formatBytes(out.buffer.length)} (${out.width}×${out.height})`,
      });
      return;
    }

    // video
    const target = Math.min(targetArg ?? 15.5 * 1024 * 1024, WA_LIMITS.videoBytes);
    await withTempDir(async (dir) => {
      const inFile = path.join(dir, `in.${media.ext}`);
      const outFile = path.join(dir, 'out.mp4');
      await fsp.writeFile(inFile, media.buffer);
      const r = await ctx.app.av.compressVideo(inFile, outFile, { targetBytes: target });
      await ctx.sendFile('video', outFile, { mime: 'video/mp4', caption: `${formatBytes(media.size)} → ${formatBytes(r.size)}` });
    });
  },
};
