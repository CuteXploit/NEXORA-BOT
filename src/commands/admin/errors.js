import { truncate } from '../../utils/text.js';
import { formatDateTime } from '../../utils/time.js';

export default {
  name: 'errors',
  aliases: ['error'],
  category: 'ADMIN',
  description: 'Error terbaru dan pesan dead-letter',
  usage: '.errors [jumlah]',
  access: 'admin',
  cooldown: 2,
  async run(ctx) {
    const { app } = ctx;
    const n = Math.min(Math.max(parseInt(ctx.args[0], 10) || 8, 1), 20);
    const errs = app.repos.errors.recent(n);
    const dead = app.repos.outbox.deadList(5);
    const lines = ['*Error terbaru*'];
    if (!errs.length) lines.push('• tidak ada 🎉');
    for (const e of errs) lines.push(`• ${formatDateTime(e.created_at, ctx.env.BOT_TZ, 'id').replace(/^.*?, /, '')} [${e.source ?? '-'}] ${truncate(e.message, 140)}`);
    lines.push('', `*Dead-letter* (${app.repos.outbox.stats().dead} total, 5 terbaru)`);
    if (!dead.length) lines.push('• kosong');
    for (const d of dead) lines.push(`• #${d.id} → ${d.to_number.slice(0, 4)}****${d.to_number.slice(-3)} (${d.category}, ${d.attempts}×): ${truncate(d.last_error ?? '-', 100)}`);
    ctx.reply(lines.join('\n'));
  },
};
