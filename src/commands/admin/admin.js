import { UserError } from '../../utils/errors.js';
import { normalizeNumber, isValidNumber } from '../../utils/phone.js';
import { formatCategory } from '../../utils/menu.js';

export default {
  name: 'admin',
  category: 'ADMIN',
  description: 'Panel admin; juga .admin add|remove <nomor> dan .admin list',
  usage: '.admin [add|remove|list <nomor>]',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const { app } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const sub = (ctx.args[0] || '').toLowerCase();

    if (sub === 'list') {
      const fromEnv = ctx.env.ADMIN_NUMBERS.map((n) => `${n} (.env)`);
      const fromDb = app.repos.admins.list().map((n) => `${n} (database)`);
      ctx.reply('*Admin*\n' + [...fromEnv, ...fromDb].join('\n'));
      return;
    }
    if (sub === 'add' || sub === 'remove') {
      const n = normalizeNumber(ctx.args[1]);
      if (!isValidNumber(n)) throw new UserError(`Tulis nomornya, contoh: *${prefix}admin ${sub} 628123456789*`);
      if (sub === 'add') {
        app.repos.admins.add(n, ctx.user.number);
        ctx.reply(`✅ ${n} sekarang admin.`);
      } else {
        if (ctx.env.ADMIN_NUMBERS.includes(n)) throw new UserError('Admin dari file .env tidak bisa dihapus lewat chat. Ubah ADMIN_NUMBERS lalu restart.');
        ctx.reply(app.repos.admins.remove(n) ? `✅ ${n} bukan admin lagi.` : 'Nomor itu bukan admin dari database.');
      }
      return;
    }

    const s = app.repos.outbox.stats();
    const head =
      `*Panel Admin*\n` +
      `• Pengguna: ${app.repos.users.count()} (opt-in ${app.repos.users.countOptedIn()}, diban ${app.repos.users.countBanned()})\n` +
      `• Mode maintenance: ${app.repos.settings.getBool('maintenance', false) ? 'ON' : 'off'}\n` +
      `• AI global: ${app.ai.globalEnabled ? 'on' : 'OFF'}\n` +
      `• Akses: ${app.repos.settings.get('access_mode', ctx.env.ACCESS_MODE)}\n` +
      `• Antrean keluar: ${s.pending} menunggu, ${s.dead} dead-letter`;
    if (app.adapter.supportsInteractive) {
      ctx.replyButtons(head, [
        { id: `cmd:${prefix}stats`, title: 'Statistik' },
        { id: `cmd:${prefix}health`, title: 'Kesehatan' },
        { id: `cmd:${prefix}errors`, title: 'Error' },
      ]);
      return;
    }
    const groups = app.registry.grouped({ isAdmin: true, repos: app.repos }).filter((g) => g.category === 'ADMIN');
    ctx.reply(head + '\n\n' + groups.map((g) => formatCategory(g, prefix)).join('\n'));
  },
};
