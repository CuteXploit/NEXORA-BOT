import { parseOnOff } from '../../utils/menu.js';

export default {
  name: 'ai global',
  aliases: ['aiglobal'],
  category: 'ADMIN',
  description: 'Nyalakan/matikan fitur AI untuk semua pengguna',
  usage: '.ai global on|off',
  access: 'admin',
  cooldown: 2,
  feature: 'aiglobal',
  async run(ctx) {
    // "ai global on" -> args = ["on"]; "aiglobal on" -> args = ["on"]
    const v = parseOnOff(ctx.args[0]);
    if (v === null) {
      ctx.reply(`AI global saat ini: *${ctx.app.ai.globalEnabled ? 'on' : 'OFF'}*. Ubah dengan *${ctx.env.COMMAND_PREFIX}ai global on|off*.`);
      return;
    }
    ctx.app.repos.settings.setBool('ai_global', v);
    ctx.reply(v ? '🤖 Fitur AI *dinyalakan* untuk semua pengguna.' : '🤖 Fitur AI *dimatikan* untuk semua pengguna. Fitur lain tetap berjalan.');
  },
};
