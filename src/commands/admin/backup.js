import { backupDatabase, listBackups } from '../../services/maintenance.js';
import { formatBytes } from '../../utils/text.js';
import { formatDateTime } from '../../utils/time.js';
import path from 'node:path';

export default {
  name: 'backup',
  aliases: ['cadangan'],
  category: 'ADMIN',
  description: 'Buat cadangan database sekarang (otomatis harian, simpan 7 hari). ".backup list" menampilkan daftar',
  usage: '.backup [list]',
  access: 'admin',
  cooldown: 10,
  async run(ctx) {
    const { app, env } = ctx;
    if ((ctx.args[0] || '').toLowerCase() === 'list') {
      const l = listBackups(app.paths.backups).slice(0, 10);
      ctx.reply(l.length ? '*Cadangan*\n' + l.map((b) => `• ${b.name} — ${formatBytes(b.size)} (${formatDateTime(b.mtime, env.BOT_TZ, 'id')})`).join('\n') : 'Belum ada cadangan.');
      return;
    }
    const r = await backupDatabase(app, 'manual');
    ctx.reply(`💾 Cadangan dibuat: ${path.basename(r.file)}\nRetensi ${env.BACKUP_RETENTION_DAYS} hari${r.removed ? `, ${r.removed} cadangan lama dihapus` : ''}.`);
  },
};
