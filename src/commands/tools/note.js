import { UserError } from '../../utils/errors.js';
import { truncate } from '../../utils/text.js';

const MAX_NOTES = 100;

export default {
  name: 'note',
  aliases: ['catat', 'catatan'],
  category: 'TOOLS',
  description: 'Catatan pribadi: tambah, lihat, hapus',
  usage: '.note <teks> | .note list | .note del <no> | .note clear',
  cooldown: 1,
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const first = (ctx.args[0] || '').toLowerCase();
    const list = () => app.repos.notes.list(user.id);

    if (!ctx.rawArgs.trim() || first === 'list' || first === 'daftar') {
      const notes = list();
      ctx.reply(
        notes.length
          ? '*Catatan Anda*\n' + notes.map((n, i) => `${i + 1}. ${n.text}`).join('\n') + `\n\nHapus: *${prefix}note del <no>*`
          : `Belum ada catatan. Tambah dengan *${prefix}note <teks>*.`,
      );
      return;
    }
    if (first === 'del' || first === 'hapus') {
      const n = parseInt(ctx.args[1], 10);
      const item = list()[n - 1];
      if (!item) throw new UserError(`Nomor tidak ada. Lihat daftar dengan *${prefix}note list*.`);
      app.repos.notes.remove(user.id, item.id);
      ctx.reply(`🗑️ Catatan #${n} dihapus: "${truncate(item.text, 60)}"`);
      return;
    }
    if (first === 'clear' || first === 'kosongkan') {
      const n = app.repos.notes.clear(user.id);
      ctx.reply(`🗑️ ${n} catatan dihapus.`);
      return;
    }
    const text = first === 'add' || first === 'tambah' ? ctx.rawArgs.trim().slice(first.length).trim() : ctx.rawArgs.trim();
    if (!text) throw new UserError('Tulis isi catatannya.');
    if (text.length > 1000) throw new UserError('Catatan terlalu panjang (maks 1000 karakter).');
    if (app.repos.notes.count(user.id) >= MAX_NOTES) throw new UserError(`Maksimal ${MAX_NOTES} catatan. Hapus yang lama dulu.`);
    app.repos.notes.add(user.id, text);
    ctx.reply(`📝 Catatan #${app.repos.notes.count(user.id)} disimpan.`);
  },
};
