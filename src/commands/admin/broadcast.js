import { inServiceWindow } from '../../database/repositories/users.js';
import { canInitiate } from '../../middleware/optin.js';
import { UserError } from '../../utils/errors.js';
import { truncate } from '../../utils/text.js';

export default {
  name: 'broadcast',
  aliases: ['siaran'],
  category: 'ADMIN',
  description: 'Kirim pesan ke pengguna yang opt-in (konfirmasi dua langkah, memakai template di luar jendela 24 jam)',
  usage: '.broadcast <pesan> | .broadcast confirm <kode> | .broadcast cancel',
  access: 'admin',
  cooldown: 5,
  async run(ctx) {
    const { app, user, env } = ctx;
    const prefix = env.COMMAND_PREFIX;
    const sub = (ctx.args[0] || '').toLowerCase();

    if (sub === 'cancel' || sub === 'batal') {
      app.repos.pending.consume(user.id, 'broadcast', app.repos.pending.peek(user.id, 'broadcast')?.code ?? '');
      ctx.reply('Broadcast yang menunggu konfirmasi dibatalkan.');
      return;
    }

    if (sub === 'confirm' || sub === 'konfirmasi') {
      const res = app.repos.pending.consume(user.id, 'broadcast', ctx.args[1]);
      if (!res) throw new UserError('Kode salah atau sudah kedaluwarsa (berlaku 5 menit). Buat ulang dengan *' + prefix + 'broadcast <pesan>*.');
      const text = res.payload.text;
      const recipients = app.repos.users.listBroadcastable();
      let queued = 0;
      for (const r of recipients) {
        if (!canInitiate(r)) continue;
        const body = `${text}\n\n_Balas *${prefix}stop* untuk berhenti menerima pesan ini._`;
        const id = app.outbox.enqueue(
          r.number,
          { type: 'text', text: body },
          { category: 'initiated', template: { name: env.WA_TEMPLATE_BROADCAST, lang: env.WA_TEMPLATE_LANG, params: [text] } },
        );
        if (id) queued++;
      }
      app.logger.warn({ queued }, 'broadcast dikirim ke antrean oleh admin');
      ctx.reply(`📣 Broadcast masuk antrean untuk ${queued} penerima. Pengiriman dibatasi ${env.OUTBOX_RATE_PER_SEC} pesan/detik. Pantau lewat *${prefix}health*.`);
      return;
    }

    const text = ctx.rawArgs.trim();
    if (!text) throw new UserError(`Tulis pesannya: *${prefix}broadcast <pesan>*. Hanya pengguna yang sudah *${prefix}start* (opt-in) yang akan menerima.`);
    if (text.length > 900) throw new UserError('Pesan broadcast maksimal 900 karakter.');

    const recipients = app.repos.users.listBroadcastable().filter(canInitiate);
    const now = Date.now();
    const inWindow = recipients.filter((r) => inServiceWindow(r, now)).length;
    const needTemplate = recipients.length - inWindow;
    if (!recipients.length) throw new UserError('Belum ada pengguna yang opt-in (*' + prefix + 'start*). Tidak ada yang bisa dikirimi.');

    const code = app.repos.pending.create(user.id, 'broadcast', { text }, 5 * 60 * 1000);
    ctx.reply(
      `📣 *Pratinjau broadcast*\n"${truncate(text, 300)}"\n\n` +
        `• Penerima (opt-in): ${recipients.length}\n` +
        `• Dalam jendela 24 jam (pesan biasa): ${inWindow}\n` +
        `• Di luar jendela (dikirim sebagai template *${env.WA_TEMPLATE_BROADCAST}*): ${needTemplate}\n\n` +
        `⚠️ Pesan template dikenai biaya per pesan oleh Meta, dan template harus sudah disetujui. Pengiriman massal tanpa persetujuan penerima dilarang kebijakan WhatsApp; bot hanya mengirim ke yang opt-in.\n\n` +
        `Untuk mengirim (berlaku 5 menit): *${prefix}broadcast confirm ${code}*\nUntuk membatalkan: *${prefix}broadcast cancel*`,
    );
  },
};
