import { PDFParse } from 'pdf-parse';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'summarize',
  aliases: ['rangkum', 'ringkas'],
  category: 'AI',
  description: 'Rangkum teks panjang, pesan yang dibalas, atau dokumen PDF',
  usage: '.summarize <teks> | balas pesan | kirim PDF',
  cooldown: 5,
  async run(ctx) {
    const { app } = ctx;
    app.ai.assertAvailable();
    let text = ctx.rawArgs.trim();

    if (!text) text = ctx.repliedText() || '';

    if (!text) {
      // dokumen PDF dari pesan ini atau pesan yang dibalas
      let media = null;
      try {
        media = await ctx.getMedia({ kinds: ['document'], allowRecent: false });
      } catch (err) {
        if (ctx.msg.type === 'document') throw err;
      }
      if (media) {
        if (media.ext !== 'pdf') throw new UserError('Saat ini hanya PDF yang bisa dirangkum. Untuk dokumen lain, salin teksnya.');
        const parser = new PDFParse({ data: new Uint8Array(media.buffer) });
        try {
          const parsed = await parser.getText({ first: 40 }); // maks 40 halaman pertama
          text = (parsed.text || '').replace(/\s+\n/g, '\n').trim();
        } catch (err) {
          app.logger.warn({ err: err.message }, 'PDF gagal dibaca');
          throw new UserError('PDF tidak bisa dibaca (mungkin terkunci atau berupa gambar hasil scan). Coba *.ocr* untuk gambar.');
        } finally {
          await parser.destroy().catch(() => {});
        }
        if (!text) throw new UserError('PDF ini tidak berisi teks yang bisa dibaca (kemungkinan hasil scan).');
      }
    }
    if (!text) throw new UserError(`Tidak ada teks untuk dirangkum. Pakai *${ctx.env.COMMAND_PREFIX}summarize <teks>*, balas sebuah pesan, atau kirim PDF dengan caption *${ctx.env.COMMAND_PREFIX}summarize*.`);

    ctx.reply(await app.ai.summarize(ctx.user, text));
  },
};
