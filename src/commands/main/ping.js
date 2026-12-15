import { chatCard } from '../../utils/chatDesign.js';
export default {
  name: 'ping', category: 'MAIN', description: 'Cek apakah bot merespons dan berapa lama pesan Anda sampai', usage: '.ping', cooldown: 2, public: true,
  async run(ctx) {
    const delay = Math.max(0, Date.now() - ctx.msg.timestamp);
    ctx.reply(chatCard('Connection Check', `🏓 *PONG!*\n\n⚡ Respons diterima dalam *${delay} ms*.\n🟢 Bot siap digunakan.`, { icon: '📡' }));
  },
};
