import { normalizeNumber, isValidNumber } from '../../utils/phone.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'allow',
  aliases: ['izinkan'],
  category: 'ADMIN',
  description: 'Izinkan pengguna memakai bot (berlaku saat akses = allowlist). ".allow list" menampilkan daftar',
  usage: '.allow <nomor> | .allow list',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const { app } = ctx;
    if ((ctx.args[0] || '').toLowerCase() === 'list') {
      const list = app.repos.users.listAllowed();
      ctx.reply(`*Diizinkan* (mode akses: ${app.repos.settings.get('access_mode', ctx.env.ACCESS_MODE)})\n${list.length ? list.join('\n') : '• kosong'}`);
      return;
    }
    const n = normalizeNumber(ctx.args[0]);
    if (!isValidNumber(n)) throw new UserError(`Tulis nomornya, contoh: *${ctx.env.COMMAND_PREFIX}allow 628123456789*`);
    app.repos.users.setAllowed(n, true);
    ctx.reply(`✅ ${n} diizinkan.${app.repos.settings.get('access_mode', ctx.env.ACCESS_MODE) === 'open' ? ' (Mode akses sekarang "open": semua pengguna boleh. Ubah dengan .config access allowlist.)' : ''}`);
  },
};
