import { parseWhen, formatDateTime } from '../../utils/time.js';
import { UserError } from '../../utils/errors.js';
import { truncate } from '../../utils/text.js';

const MAX_PENDING = 50;

export default {
  name: 'remind',
  aliases: ['ingatkan', 'pengingat'],
  category: 'TOOLS',
  description: 'Atur pengingat (butuh .start). Waktu: 10m, 2 jam, 17:30, besok 08:00, 2026-12-25 09:00',
  usage: '.remind <waktu> <pesan> | .remind list | .remind del <no>',
  cooldown: 2,
  feature: 'remind',
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const sub = (ctx.args[0] || '').toLowerCase();

    if (sub === 'list' || sub === 'daftar') {
      const list = app.repos.reminders.listPending(user.id);
      if (!list.length) {
        ctx.reply('Tidak ada pengingat yang menunggu.');
        return;
      }
      ctx.reply(
        '*Pengingat Anda*\n' +
          list.map((r, i) => `${i + 1}. ${formatDateTime(r.due_at, ctx.env.BOT_TZ, ctx.lang)}\n   ${truncate(r.text, 80)}`).join('\n') +
          `\n\nBatalkan dengan *${prefix}remind del <no>*`,
      );
      return;
    }
    if (sub === 'del' || sub === 'hapus' || sub === 'batal') {
      const list = app.repos.reminders.listPending(user.id);
      const n = parseInt(ctx.args[1], 10);
      const item = list[n - 1];
      if (!item) throw new UserError(`Nomor tidak ada. Lihat daftar dengan *${prefix}remind list*.`);
      app.repos.reminders.cancel(user.id, item.id);
      ctx.reply(`🗑️ Pengingat #${n} dibatalkan.`);
      return;
    }

    if (!ctx.rawArgs.trim()) {
      throw new UserError(`Contoh: *${prefix}remind 30m minum obat*, *${prefix}remind besok 08:00 rapat*, *${prefix}remind 17:30 pulang*`);
    }
    if (!user.opted_in) {
      throw new UserError(`Pengingat dikirim bot lebih dulu, jadi perlu persetujuan Anda. Kirim *${prefix}start* dulu, lalu ulangi perintah ini.`);
    }
    const parsed = parseWhen(ctx.rawArgs, Date.now(), ctx.env.BOT_TZ);
    if (!parsed) throw new UserError(`Format waktu tidak dikenali. Contoh: *10m*, *2 jam*, *17:30*, *besok 08:00*, *2026-12-25 09:00*.`);
    if (!parsed.text) throw new UserError('Tulis pesan pengingatnya setelah waktu.');
    if (parsed.text.length > 500) throw new UserError('Pesan pengingat terlalu panjang (maks 500 karakter).');
    const now = Date.now();
    if (parsed.dueAt < now + 5000) throw new UserError('Waktu pengingat sudah lewat atau terlalu dekat.');
    if (parsed.dueAt > now + 365 * 86400000) throw new UserError('Pengingat maksimal 1 tahun ke depan.');
    if (app.repos.reminders.countPending(user.id) >= MAX_PENDING) throw new UserError(`Maksimal ${MAX_PENDING} pengingat aktif. Hapus yang lama dengan *${prefix}remind del <no>*.`);

    app.repos.reminders.add(user.id, parsed.text, parsed.dueAt);
    ctx.reply(
      `⏰ Siap! Saya ingatkan pada *${formatDateTime(parsed.dueAt, ctx.env.BOT_TZ, ctx.lang)}*:\n"${parsed.text}"\n\n` +
        `_Catatan: jika saat itu sudah lewat 24 jam dari pesan terakhir Anda, pengingat dikirim lewat template resmi WhatsApp._`,
    );
  },
};
