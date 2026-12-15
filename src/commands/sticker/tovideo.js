import { animatedStickerToMp4 } from '../../services/sticker/index.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'tovideo',
  aliases: ['tomp4'],
  category: 'STIKER',
  description: 'Ubah stiker animasi menjadi video MP4',
  usage: '.tovideo (balas stiker animasi)',
  cooldown: 6,
  async run(ctx) {
    const media = await ctx.getMedia({ kinds: ['image'] });
    if (media.ext !== 'webp') throw new UserError('Itu bukan stiker. Balas sebuah stiker animasi dengan *' + ctx.env.COMMAND_PREFIX + 'tovideo*.');
    const out = await animatedStickerToMp4(media.buffer, { jobs: ctx.app.jobs, timeoutMs: ctx.env.JOB_TIMEOUT_MS });
    await ctx.sendBuffer('video', out.buffer, { ext: 'mp4', mime: 'video/mp4', caption: `${out.frames} frame, ${out.fps} fps` });
  },
};
