import { parseResizeSpec, resizeImage } from '../../services/multimedia/image.js';
import { UserError } from '../../utils/errors.js';
import { WA_LIMITS } from '../../config/constants.js';

export default {
  name: 'resize',
  aliases: ['ubahukuran'],
  category: 'MEDIA',
  description: 'Ubah ukuran gambar: 800x600, 800 (lebar), x600 (tinggi), 50%, atau 800x600! (paksa)',
  usage: '.resize <ukuran>',
  cooldown: 4,
  async run(ctx) {
    if (!ctx.args[0]) throw new UserError('Tulis ukurannya, contoh: *.resize 800x600*, *.resize 800*, *.resize 50%*');
    const spec = parseResizeSpec(ctx.args[0]);
    const media = await ctx.getMedia({ kinds: ['image'] });
    const out = await ctx.app.jobs.run(() => resizeImage(media.buffer, spec));
    const sendAsImage = ['jpg', 'png'].includes(out.ext) && out.buffer.length <= WA_LIMITS.imageBytes;
    await ctx.sendBuffer(sendAsImage ? 'image' : 'document', out.buffer, {
      ext: out.ext,
      mime: `image/${out.ext === 'jpg' ? 'jpeg' : out.ext}`,
      filename: `resize.${out.ext}`,
      caption: `${out.width}×${out.height} px`,
    });
  },
};
