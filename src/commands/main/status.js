import { formatDuration } from '../../utils/text.js';
import { chatCard } from '../../utils/chatDesign.js';
export default {
  name: 'status', category: 'MAIN', description: 'Status bot saat ini', usage: '.status', cooldown: 3, public: true,
  async run(ctx) {
    const { app } = ctx;
    const maintenance = app.repos.settings.getBool('maintenance', false);
    const ai = app.ai.status();
    const body = [
      `🤖 *${app.env.BOT_NAME}*`, '',
      '╭─〔 LIVE STATUS 〕',
      `┃ Bot       : ${maintenance ? '🛠️ Perawatan' : '🟢 Online'}`,
      `┃ Uptime    : ${formatDuration(Date.now() - app.startedAt)}`,
      `┃ AI        : ${!ai.configured ? '⚪ Belum dikonfigurasi' : ai.globalEnabled ? (ai.breaker.state === 'open' ? '🟠 Gangguan sementara' : '🟢 Aktif') : '🔴 Nonaktif admin'}`,
      `┃ TTS       : ${app.tts.configured ? '🟢 Siap' : '⚪ Belum disetel'}`,
      `┃ STT       : ${app.stt.configured ? '🟢 Siap' : '⚪ Belum disetel'}`,
      `┃ Outbox    : ${app.repos.outbox.stats().pending} pesan menunggu`,
      '╰━━━━━━━━━━━━━━━━━━',
    ].join('\n');
    ctx.reply(chatCard('System Status', body, { icon: '📊' }));
  },
};
