import fsp from 'node:fs/promises';
import path from 'node:path';
import { convertImage } from '../../services/multimedia/image.js';
import { AV_FORMATS } from '../../services/multimedia/av.js';
import { withTempDir } from '../../utils/tempfiles.js';
import { UserError } from '../../utils/errors.js';

// Format yang dikirim sebagai media "asli" WhatsApp; sisanya dikirim sebagai dokumen.
const NATIVE = { jpg: ['image', 'image/jpeg'], png: ['image', 'image/png'], mp3: ['audio', 'audio/mpeg'], m4a: ['audio', 'audio/mp4'], ogg: ['audio', 'audio/ogg'], mp4: ['video', 'video/mp4'] };
const MIMES = { webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', wav: 'audio/wav', webm: 'video/webm' };

export default {
  name: 'format',
  aliases: ['convertformat', 'ubahformat'],
  category: 'MEDIA',
  description: 'Ubah format file. Gambar: jpg png webp gif avif. Audio: mp3 ogg wav m4a. Video: mp4 webm gif (atau ambil audio)',
  usage: '.format <jpg|png|webp|gif|avif|mp3|ogg|wav|m4a|mp4|webm>',
  cooldown: 6,
  async run(ctx) {
    const fmt = (ctx.args[0] || '').toLowerCase().replace(/^\./, '');
    if (!fmt) throw new UserError('Sebut format tujuan, contoh: *.format png* atau *.format mp3*');
    const media = await ctx.getMedia({ kinds: ['image', 'audio', 'video'] });

    if (media.kind === 'image') {
      const out = await ctx.app.jobs.run(() => convertImage(media.buffer, fmt));
      const [type, mime] = NATIVE[out.ext] ?? ['document', MIMES[out.ext] ?? 'application/octet-stream'];
      await ctx.sendBuffer(type, out.buffer, { ext: out.ext, mime, filename: `hasil.${out.ext}` });
      return;
    }

    const allowed = media.kind === 'audio' ? AV_FORMATS.audio : [...AV_FORMATS.video, ...AV_FORMATS.audio];
    if (!allowed.includes(fmt)) throw new UserError(`Dari ${media.kind} bisa diubah ke: ${allowed.join(', ')}.`);

    await withTempDir(async (dir) => {
      const inFile = path.join(dir, `in.${media.ext}`);
      const outFile = path.join(dir, `out.${fmt}`);
      await fsp.writeFile(inFile, media.buffer);
      if (media.kind === 'video' && AV_FORMATS.audio.includes(fmt) && !(await ctx.app.av.hasAudio(inFile))) {
        throw new UserError('Video ini tidak punya jalur audio.');
      }
      await ctx.app.av.convert(inFile, outFile, fmt);
      const [type, mime] = NATIVE[fmt] ?? ['document', MIMES[fmt] ?? 'application/octet-stream'];
      await ctx.sendFile(type, outFile, { mime, filename: `hasil.${fmt}` });
    });
  },
};
