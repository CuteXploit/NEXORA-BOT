import { parseOnOff } from '../../utils/menu.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'maintenance',
  aliases: ['perawatan'],
  category: 'ADMIN',
  description: 'Nyalakan/matikan mode maintenance (hanya admin yang dilayani)',
  usage: '.maintenance on|off',
  access: 'admin',
  cooldown: 2,
  async run(ctx) {
    const v = parseOnOff(ctx.args[0]);
    if (v === null) {
      ctx.reply(`Mode maintenance saat ini: *${ctx.app.repos.settings.getBool('maintenance', false) ? 'ON' : 'off'}*. Ubah dengan *${ctx.env.COMMAND_PREFIX}maintenance on|off*.`);
      return;
    }
    ctx.app.repos.settings.setBool('maintenance', v);
    ctx.app.logger.warn({ maintenance: v }, 'mode maintenance diubah admin');
    ctx.reply(v ? '🛠️ Mode maintenance *ON*. Pengguna biasa menerima pesan perawatan.' : '🟢 Mode maintenance *off*. Bot melayani semua pengguna.');
  },
};
