import { UserError } from '../../utils/errors.js';

export default {
  name: 'tts',
  aliases: ['suara', 'say'],
  category: 'MEDIA',
  description: 'Ubah teks menjadi pesan suara',
  usage: '.tts <teks>',
  cooldown: 6,
  async run(ctx) {
    const { app } = ctx;
    const text = (ctx.rawArgs.trim() || ctx.repliedText() || '').trim();
    if (!text) throw new UserError(`Tulis teksnya, contoh: *${ctx.env.COMMAND_PREFIX}tts selamat pagi semuanya*`);
    if (text.length > 500) throw new UserError('Teks terlalu panjang untuk suara (maks 500 karakter).');
    const ogg = await app.tts.synthesize(text, ctx.user.lang);
    await ctx.sendBuffer('audio', ogg, { ext: 'ogg', mime: 'audio/ogg' });
  },
};
