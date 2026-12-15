export default {
  name: 'deletemydata',
  aliases: ['hapusdatasaya'],
  category: 'PRIVASI',
  description: 'Hapus semua data Anda: riwayat, memori AI, catatan, tugas, pengingat',
  usage: '.deletemydata [kode]',
  cooldown: 5,
  public: true,
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const code = ctx.args[0];
    if (!code) {
      const c = app.repos.pending.create(user.id, 'deletemydata', null, 5 * 60 * 1000);
      ctx.reply(
        `⚠️ Ini akan *menghapus permanen* riwayat chat, memori AI, catatan, daftar tugas, pengingat, dan pengaturan Anda. Tidak bisa dibatalkan.\n\n` +
          `Untuk melanjutkan (berlaku 5 menit), kirim: *${prefix}deletemydata ${c}*`,
      );
      return;
    }
    const ok = app.repos.pending.consume(user.id, 'deletemydata', code);
    if (!ok) {
      ctx.reply('Kode salah atau sudah kedaluwarsa. Kirim *' + prefix + 'deletemydata* lagi untuk mendapat kode baru.');
      return;
    }
    const counts = app.repos.userData.deleteAll(user.id);
    app.logger.info({ counts }, 'data pengguna dihapus atas permintaan sendiri');
    // Konfirmasi dikirim setelah penghapusan; jendela layanan tetap terbuka karena pengguna baru saja menulis.
    ctx.reply(
      `✅ Data Anda sudah dihapus (${counts.messages} pesan, ${counts.ai_memory} memori AI, ${counts.notes} catatan, ${counts.todos} tugas, ${counts.reminders} pengingat). ` +
        `Anda juga tidak lagi menerima pesan yang bot mulai sendiri.`,
    );
  },
};
