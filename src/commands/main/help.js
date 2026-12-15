import { chatCard } from '../../utils/chatDesign.js';

export default {
  name: 'help',
  aliases: ['bantuan', 'h'],
  category: 'MAIN',
  description: 'Bantuan dan detail sebuah perintah',
  usage: '.help [perintah]',
  cooldown: 2,
  public: true,
  async run(ctx) {
    const { app } = ctx;
    const prefix = app.env.COMMAND_PREFIX;
    const name = (ctx.args.join(' ') || '').replace(prefix, '').trim().toLowerCase();

    if (!name) {
      ctx.reply(chatCard('Pusat Bantuan', [
        `🏠 *${prefix}menu*`, '   _Lihat seluruh fitur bot_', '',
        `📖 *${prefix}help <perintah>*`, '   _Pelajari cara memakai fitur_', '',
        `🛑 *${prefix}stop*`, '   _Hentikan pesan proaktif_', '',
        '💡 *Tips penggunaan*', 'Kirim media dengan caption perintah, atau balas media tersebut menggunakan perintah.',
      ].join('\n'), { icon: '📚' }));
      return;
    }

    const cmd = app.registry.byName(name) || app.registry.byName(name.split(' ')[0]);
    if (!cmd || (cmd.access === 'admin' && !ctx.isAdmin) || cmd.hidden) {
      ctx.reply(chatCard('Fitur Tidak Ditemukan', `Perintah *${name}* tidak tersedia atau kamu tidak memiliki akses.\n\nKetik *${prefix}menu* untuk melihat daftar fitur.`, { icon: '⚠️' }));
      return;
    }

    const effective = app.registry.effective(cmd, app.repos);
    const body = [
      `✨ *${prefix}${cmd.name}*`,
      `_${cmd.description}_`, '',
      '📌 *CARA PAKAI*', `┃ ${cmd.usage || prefix + cmd.name}`,
      cmd.aliases.length ? `\n🔁 *ALIAS*\n┃ ${cmd.aliases.map((alias) => prefix + alias).join(', ')}` : null,
      `\n⏱️ *COOLDOWN*\n┃ ${effective.cooldown} detik`,
      effective.access === 'admin' ? '\n👑 *AKSES*\n┃ Khusus admin' : null,
      !effective.enabled ? '\n⚠️ *STATUS*\n┃ Dinonaktifkan admin' : null,
      `\nKetik *${prefix}menu* untuk fitur lainnya.`,
    ].filter(Boolean).join('\n');
    ctx.reply(chatCard('Detail Fitur', body, { icon: '🧩' }));
  },
};
