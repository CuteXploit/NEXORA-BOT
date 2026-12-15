export default {
  name: 'ocr',
  aliases: ['bacateks'],
  category: 'MEDIA',
  description: 'Baca teks dari gambar',
  usage: '.ocr (gambar + caption, atau balas gambar)',
  cooldown: 8,
  async run(ctx) {
    const media = await ctx.getMedia({ kinds: ['image'] });
    const { text, confidence } = await ctx.app.ocr.recognize(media.buffer);
    if (!text) {
      ctx.reply('📝 Tidak ada teks yang terbaca. Coba gambar yang lebih tajam dan terang.');
      return;
    }
    ctx.reply(`📝 *Hasil OCR* (keyakinan ±${confidence}%)\n\n${text}`);
  },
};
