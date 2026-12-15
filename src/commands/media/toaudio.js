import fsp from 'node:fs/promises';
import path from 'node:path';
import { withTempDir } from '../../utils/tempfiles.js';

export default {
  name: 'toaudio',
  aliases: ['tomp3'],
  category: 'MEDIA',
  description: 'Ambil audio (MP3) dari sebuah video',
  usage: '.toaudio (video + caption, atau balas video)',
  cooldown: 8,
  async run(ctx) {
    const media = await ctx.getMedia({ kinds: ['video', 'audio'] });
    await withTempDir(async (dir) => {
      const inFile = path.join(dir, `in.${media.ext}`);
      const outFile = path.join(dir, 'out.mp3');
      await fsp.writeFile(inFile, media.buffer);
      await ctx.app.av.extractAudio(inFile, outFile);
      await ctx.sendFile('audio', outFile, { mime: 'audio/mpeg' });
    });
  },
};
