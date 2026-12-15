import { UserError } from '../../utils/errors.js';

export default {
  name: 'feedback',
  aliases: ['saran'],
  category: 'MAIN',
  description: 'Kirim masukan atau laporan masalah ke admin',
  usage: '.feedback <pesan>',
  cooldown: 60,
  async run(ctx) {
    const text = ctx.rawArgs.trim();
    if (!text) throw new UserError(`Tulis masukannya, contoh: *${ctx.env.COMMAND_PREFIX}feedback stiker animasinya kepanjangan*`);
    if (text.length > 800) throw new UserError('Masukan terlalu panjang (maks 800 karakter).');
    const who = `${ctx.user.name ? ctx.user.name + ' ' : ''}(wa.me/${ctx.user.number})`;
    const n = ctx.app.notifier.notify(null, `💬 Masukan dari ${who}:\n${text}`);
    ctx.reply(n ? '✅ Terima kasih! Masukan Anda sudah diteruskan ke admin.' : 'Masukan belum bisa diteruskan saat ini.');
  },
};
