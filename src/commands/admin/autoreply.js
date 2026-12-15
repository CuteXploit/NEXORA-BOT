import { parseOnOff } from '../../utils/menu.js';
import { chatCard } from '../../utils/chatDesign.js';

export default {
  name: 'autoreply',
  aliases: ['auto reply'],
  category: 'ADMIN',
  description: 'Atur AI yang ikut membalas percakapan otomatis di grup ini',
  usage: '.autoreply on|off|status',
  access: 'admin',
  cooldown: 2,
  feature: 'autoreply',
  async run(ctx) {
    if (!ctx.msg.isGroup) {
      ctx.reply(chatCard('Khusus Grup', 'Perintah ini hanya bisa digunakan di dalam grup WhatsApp.', { icon: '⚠️' }));
      return;
    }
    const { repos } = ctx.app;
    const chatKey = ctx.msg.chatId;
    const current = repos.ai.prefs.get(0, 'auto_reply', '0', chatKey) === '1';
    const arg = (ctx.args[0] || 'status').toLowerCase();
    if (arg === 'status') {
      ctx.reply(chatCard('AI Auto-Reply', `Status grup : *${current ? '🟢 AKTIF' : '🔴 MATI'}*\n\nAktifkan : *${ctx.env.COMMAND_PREFIX}autoreply on*\nMatikan  : *${ctx.env.COMMAND_PREFIX}autoreply off*`, { icon: '🤖' }));
      return;
    }
    const value = parseOnOff(arg);
    if (value === null) {
      ctx.reply(chatCard('Format Perintah', `Gunakan salah satu:\n• *${ctx.env.COMMAND_PREFIX}autoreply on*\n• *${ctx.env.COMMAND_PREFIX}autoreply off*\n• *${ctx.env.COMMAND_PREFIX}autoreply status*`, { icon: '💡' }));
      return;
    }
    if (value && !ctx.app.ai.configured) {
      ctx.reply(chatCard('AI Belum Siap', 'Provider AI belum dikonfigurasi. Periksa pengaturan provider di file .env.', { icon: '⚠️' }));
      return;
    }
    if (value && !ctx.app.ai.globalEnabled) {
      ctx.reply(chatCard('AI Global Nonaktif', 'Admin perlu mengaktifkan AI global terlebih dahulu dengan *.ai global on*.', { icon: '⚠️' }));
      return;
    }
    repos.ai.prefs.set(0, 'auto_reply', value ? '1' : '0', chatKey);
    ctx.reply(chatCard(value ? 'Auto-Reply Diaktifkan' : 'Auto-Reply Dimatikan', value
      ? '🟢 AI sekarang dapat ikut menanggapi percakapan teks di grup ini.\n\nGunakan *.autoreply off* kapan saja untuk menonaktifkannya. Pesan yang diproses akan dikirim ke layanan AI.'
      : '🔴 AI tidak akan lagi membalas percakapan secara otomatis di grup ini.\n\nPerintah AI manual seperti *.ai pertanyaan* tetap bisa digunakan.', { icon: '🤖' }));
  },
};
