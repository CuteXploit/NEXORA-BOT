import { formatDuration, formatBytes } from '../../utils/text.js';
import { listBackups } from '../../services/maintenance.js';

export default {
  name: 'health',
  aliases: ['kesehatan'],
  category: 'ADMIN',
  description: 'Kesehatan bot: memori, antrean, provider, koneksi Meta, cadangan terakhir',
  usage: '.health',
  access: 'admin',
  cooldown: 3,
  async run(ctx) {
    const { app, env } = ctx;
    const mem = process.memoryUsage();
    const ob = app.repos.outbox.stats();
    const inb = app.inbound.stats();
    const q = app.quota.snapshot().filter((s) => s.requests || s.errors || s.limit);
    const backups = listBackups(app.paths.backups);
    const meta = app.adapter.name === 'cloud' ? await app.adapter.health() : null;
    const lines = [
      `*Kesehatan ${env.BOT_NAME}*`,
      `• Adapter: ${app.adapter.name}${meta ? ` — ${meta.ok ? `🟢 Meta OK (${meta.number ?? '-'}, kualitas ${meta.quality ?? '-'}, tier ${meta.tier ?? '-'})` : `🔴 ${meta.error}`}` : ''}`,
      `• Uptime: ${formatDuration(Date.now() - app.startedAt)}`,
      `• Memori: ${formatBytes(mem.rss)} (batas peringatan ${env.MEMORY_ALERT_MB} MB)`,
      `• Antrean keluar: ${ob.pending} menunggu, ${ob.sending} dikirim, ${ob.dead} dead-letter${ob.oldestPendingMs > 60000 ? `, tertua ${formatDuration(ob.oldestPendingMs)}` : ''}`,
      `• Pesan masuk: ${inb.processed} diproses, ${inb.failed} gagal, ${inb.duplicates} duplikat, ${inb.inflight} berjalan`,
      `• Pekerjaan berat: ${app.jobs.stats.running}/${app.jobs.stats.max} berjalan, ${app.jobs.stats.waiting} menunggu`,
      `• AI: ${app.ai.configured ? `${env.AI_MODEL} — circuit ${app.ai.breaker.state}${app.ai.globalEnabled ? '' : ' (dimatikan admin)'}` : 'belum dikonfigurasi'}`,
      `• TTS: ${app.tts.configured ? `${env.TTS_PROVIDER} — circuit ${app.tts.breaker.state}` : 'belum dikonfigurasi'}  STT: ${app.stt.configured ? `${env.STT_PROVIDER} — circuit ${app.stt.breaker.state}` : 'belum dikonfigurasi'}`,
      ...q.map((s) => `• Kuota ${s.provider}: ${s.requests}${s.limit ? `/${s.limit}` : ''} permintaan, ${s.errors} error`),
      `• Cadangan terakhir: ${backups[0] ? `${backups[0].name} (${formatBytes(backups[0].size)})` : 'belum ada'}`,
      `• Maintenance: ${app.repos.settings.getBool('maintenance', false) ? 'ON' : 'off'}`,
    ];
    ctx.reply(lines.join('\n'));
  },
};
