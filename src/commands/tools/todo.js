import { UserError } from '../../utils/errors.js';

const MAX_TODOS = 100;

export default {
  name: 'todo',
  aliases: ['tugas'],
  category: 'TOOLS',
  description: 'Daftar tugas: tambah, centang, hapus',
  usage: '.todo <tugas> | .todo list | .todo done <no> | .todo undo <no> | .todo del <no> | .todo clear',
  cooldown: 1,
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const first = (ctx.args[0] || '').toLowerCase();
    const items = () => app.repos.todos.list(user.id);
    const show = () => {
      const t = items();
      if (!t.length) return `Daftar tugas kosong. Tambah dengan *${prefix}todo <tugas>*.`;
      return '*Daftar tugas*\n' + t.map((x, i) => `${x.done ? '✅' : '⬜'} ${i + 1}. ${x.done ? `~${x.text}~` : x.text}`).join('\n');
    };
    const pick = () => {
      const n = parseInt(ctx.args[1], 10);
      const item = items()[n - 1];
      if (!item) throw new UserError(`Nomor tidak ada. Lihat daftar dengan *${prefix}todo list*.`);
      return { n, item };
    };

    if (!ctx.rawArgs.trim() || first === 'list' || first === 'daftar') return ctx.reply(show());

    if (['done', 'selesai', 'centang'].includes(first)) {
      const { item } = pick();
      app.repos.todos.setDone(user.id, item.id, true);
      return ctx.reply('✅ Ditandai selesai.\n\n' + show());
    }
    if (['undo', 'batalselesai'].includes(first)) {
      const { item } = pick();
      app.repos.todos.setDone(user.id, item.id, false);
      return ctx.reply('⬜ Tanda selesai dibatalkan.\n\n' + show());
    }
    if (first === 'del' || first === 'hapus') {
      const { item } = pick();
      app.repos.todos.remove(user.id, item.id);
      return ctx.reply('🗑️ Tugas dihapus.\n\n' + show());
    }
    if (first === 'clear' || first === 'bersihkan') {
      const all = (ctx.args[1] || '').toLowerCase() === 'all';
      const n = all ? app.repos.todos.clear(user.id) : app.repos.todos.clearDone(user.id);
      return ctx.reply(`🗑️ ${n} tugas ${all ? '' : 'yang sudah selesai '}dihapus.`);
    }
    const text = first === 'add' || first === 'tambah' ? ctx.rawArgs.trim().slice(first.length).trim() : ctx.rawArgs.trim();
    if (!text) throw new UserError('Tulis tugasnya.');
    if (text.length > 300) throw new UserError('Tugas terlalu panjang (maks 300 karakter).');
    if (app.repos.todos.count(user.id) >= MAX_TODOS) throw new UserError(`Maksimal ${MAX_TODOS} tugas.`);
    app.repos.todos.add(user.id, text);
    return ctx.reply('⬜ Tugas ditambahkan.\n\n' + show());
  },
};
