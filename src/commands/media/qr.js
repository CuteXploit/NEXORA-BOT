import QRCode from 'qrcode';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'qr',
  aliases: ['qrcode'],
  category: 'MEDIA',
  description: 'Buat kode QR dari teks atau tautan',
  usage: '.qr <teks atau tautan>',
  cooldown: 4,
  async run(ctx) {
    const text = ctx.rawArgs.trim() || ctx.repliedText() || '';
    if (!text) throw new UserError(`Tulis isinya, contoh: *${ctx.env.COMMAND_PREFIX}qr https://contoh.com*`);
    if (text.length > 900) throw new UserError('Teks terlalu panjang untuk QR (maks 900 karakter).');
    const png = await QRCode.toBuffer(text, { type: 'png', width: 512, margin: 2, errorCorrectionLevel: 'M' });
    await ctx.sendBuffer('image', png, { ext: 'png', mime: 'image/png', caption: 'Kode QR Anda' });
  },
};
