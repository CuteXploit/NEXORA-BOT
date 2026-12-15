import { stickerToPng } from '../../services/sticker/index.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'toimg',
  aliases: ['toimage'],
  category: 'STIKER',
  description: 'Ubah stiker menjadi gambar PNG (stiker animasi: frame pertama)',
  usage: '.toimg (balas stiker)',
  cooldown: 3,
  feature: 'toimg',
  async run(ctx) {
    const media = await ctx.getMedia({ kinds: ['image'] });
    if (media.ext !== 'webp') throw new UserError('Itu bukan stiker. Balas sebuah stiker dengan *' + ctx.env.COMMAND_PREFIX + 'toimg*.');
    const png = await stickerToPng(media.buffer);
    await ctx.sendBuffer('image', png, { ext: 'png', mime: 'image/png' });
  },
};
