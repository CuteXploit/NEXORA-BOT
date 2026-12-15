export default {
  name: 'stats',
  aliases: ['statistik'],
  category: 'ADMIN',
  description: 'Statistik pesan, pengguna, dan pemakaian fitur',
  usage: '.stats',
  access: 'admin',
  cooldown: 2,
  async run(ctx) {
    const { app } = ctx;
    const day = app.quota.today();
    const startOfDay = Date.now() - 24 * 3600 * 1000;
    const totals = app.repos.usage.dayTotals(day);
    const api = app.repos.apiUsage.day(day);
    const lines = [
      `*Statistik* (${day})`,
      `• Pengguna: ${app.repos.users.count()} total, ${app.repos.users.countActiveSince(startOfDay)} aktif 24 jam, ${app.repos.users.countOptedIn()} opt-in`,
      `• Pesan masuk 24 jam: ${app.repos.messages.countSince(startOfDay, 'in')}, keluar: ${app.repos.messages.countSince(startOfDay, 'out')}`,
      `• Pesan tersimpan: ${app.repos.messages.countAll()}`,
      `• Error 24 jam: ${app.repos.errors.countSince(startOfDay)}`,
      `• Duplikat webhook diabaikan: ${app.inbound.stats().duplicates}, tanda tangan ditolak: ${app.stats.rejectedSignatures}`,
      '',
      '*Fitur dipakai hari ini*',
      ...(totals.length ? totals.slice(0, 12).map((t) => `• ${t.feature}: ${t.count}× oleh ${t.users} pengguna`) : ['• belum ada']),
    ];
    if (api.length) {
      lines.push('', '*Pemakaian provider hari ini*', ...api.map((a) => `• ${a.provider}: ${a.requests} permintaan, ${a.errors} error${a.tokens_in ? `, ${a.tokens_in}+${a.tokens_out} token` : ''}`));
    }
    ctx.reply(lines.join('\n'));
  },
};
