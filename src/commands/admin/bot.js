import { parseOnOff } from '../../utils/menu.js';
import { chatCard } from '../../utils/chatDesign.js';

export default {
  name: 'bot',
  aliases: ['botgrup'],
  category: 'ADMIN',
  description: 'Matikan/nyalakan bot di grup ini saja (bot diam total saat mati)',
  usage: '.bot off | .bot on | .bot status (di dalam grup)',
  access: 'admin',
  cooldown: 2,
  feature: 'botgroup',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    if (!ctx.msg.isGroup) {
      ctx.reply(chatCard('Khusus Grup', `Jalankan perintah ini di dalam grup yang ingin diatur. Pengaturan hanya berlaku untuk grup tersebut.`, { icon: '⚠️' }));
      return;
    }
    const { settings } = ctx.app.repos;
    const key = `group_muted:${ctx.msg.chatId}`;
    const muted = settings.getBool(key, false);
    const arg = (ctx.args[0] || 'status').toLowerCase();
    if (arg === 'status') {
      ctx.reply(chatCard('Status Bot di Grup', `Bot di grup ini: *${muted ? '🔴 MATI (diam total)' : '🟢 AKTIF'}*\n\nMatikan : *${p}bot off*\nNyalakan : *${p}bot on*\n\n_Hanya berlaku untuk grup ini; grup lain tidak terpengaruh._`, { icon: '🤖' }));
      return;
    }
    const v = parseOnOff(arg);
    if (v === null) {
      ctx.reply(chatCard('Format Perintah', `• *${p}bot off*\n• *${p}bot on*\n• *${p}bot status*`, { icon: '💡' }));
      return;
    }
    if (v) {
      settings.delete(key);
      ctx.reply(chatCard('Bot Aktif', '🟢 Bot kembali aktif di grup ini.', { icon: '🤖' }));
    } else {
      settings.setBool(key, true);
      ctx.reply(chatCard('Bot Dimatikan', `🔴 Bot sekarang diam total di grup ini: tidak membalas perintah, game, maupun AI.\n\nHanya admin bot yang bisa menyalakannya lagi dengan *${p}bot on*. Grup lain tidak terpengaruh.`, { icon: '🤖' }));
    }
  },
};
