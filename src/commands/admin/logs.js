import { tailLog } from '../../utils/logger.js';
import { truncate } from '../../utils/text.js';

function condense(line) {
  try {
    const o = JSON.parse(line);
    const lvl = { 10: 'TRC', 20: 'DBG', 30: 'INF', 40: 'WRN', 50: 'ERR', 60: 'FTL' }[o.level] || o.level;
    const t = String(o.time || '').slice(11, 19);
    return truncate(`${t} ${lvl} ${o.msg ?? ''}${o.err ? ` | ${o.err}` : ''}`, 160);
  } catch {
    return truncate(line, 160);
  }
}

export default {
  name: 'logs',
  aliases: ['log'],
  category: 'ADMIN',
  description: 'Tampilkan n baris log terakhir (maks 40; nomor dan token sudah disamarkan)',
  usage: '.logs [n]',
  access: 'admin',
  cooldown: 3,
  async run(ctx) {
    const n = Math.min(Math.max(parseInt(ctx.args[0], 10) || 15, 1), 40);
    const lines = tailLog(ctx.app.paths.logs, n);
    ctx.reply(lines.length ? '```\n' + lines.map(condense).join('\n') + '\n```' : 'Belum ada log hari ini.');
  },
};
