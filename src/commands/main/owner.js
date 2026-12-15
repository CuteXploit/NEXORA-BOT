export default {
  name: 'owner',
  aliases: ['pemilik'],
  category: 'MAIN',
  description: 'Kontak pemilik/admin bot',
  usage: '.owner',
  cooldown: 5,
  public: true,
  async run(ctx) {
    const n = ctx.env.ADMIN_NUMBERS[0];
    ctx.reply(`👤 Pemilik bot: wa.me/${n}\nUntuk saran atau laporan masalah, bisa juga lewat *${ctx.env.COMMAND_PREFIX}feedback <pesan>*.`);
  },
};
