import { formatDuration } from '../../utils/text.js';

export default {
  name: 'runtime',
  aliases: ['uptime'],
  category: 'MAIN',
  description: 'Sudah berapa lama bot berjalan',
  usage: '.runtime',
  cooldown: 3,
  public: true,
  async run(ctx) {
    ctx.reply(`⏱️ Bot sudah berjalan ${formatDuration(Date.now() - ctx.app.startedAt)} sejak proses terakhir dimulai.`);
  },
};
