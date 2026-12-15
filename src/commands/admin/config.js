import { UserError } from '../../utils/errors.js';
import { parseOnOff } from '../../utils/menu.js';
import { describeStyle } from '../../services/ai/styles.js';

export default {
  name: 'config',
  aliases: ['konfig'],
  category: 'ADMIN',
  description: 'Lihat/ubah pengaturan: mode akses, aktif/nonaktif command, cooldown, level akses',
  usage: '.config | .config access open|allowlist | .config cmd <nama> on|off | .config cooldown <nama> <detik> | .config level <nama> admin|user | .config reset <nama>',
  access: 'admin',
  cooldown: 1,
  async run(ctx) {
    const { app } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const sub = (ctx.args[0] || '').toLowerCase();
    const findCmd = (name) => {
      const c = app.registry.byName(String(name || '').replace(prefix, '').toLowerCase());
      if (!c) throw new UserError(`Command "${name}" tidak ada.`);
      return c;
    };

    if (!sub) {
      const overrides = app.repos.commandConfig.all();
      ctx.reply(
        `*Konfigurasi*\n• Mode akses: ${app.repos.settings.get('access_mode', ctx.env.ACCESS_MODE)}\n• Maintenance: ${app.repos.settings.getBool('maintenance', false) ? 'ON' : 'off'}\n• AI global: ${app.ai.globalEnabled ? 'on' : 'OFF'}\n• Auto-reply chat pribadi: ${app.ai.privateAutoReply ? 'on' : 'OFF'}\n• Gaya bot: ${describeStyle(app.repos.settings)}\n• Awalan: ${prefix}\n• Zona waktu: ${ctx.env.BOT_TZ}\n` +
          `• Retensi pesan: ${ctx.env.MESSAGE_RETENTION_DAYS} hari\n\n*Override command*\n` +
          (overrides.length
            ? overrides.map((o) => `• ${o.command}: ${[o.enabled === 0 ? 'NONAKTIF' : null, o.access ? `akses=${o.access}` : null, o.cooldown != null ? `cooldown=${o.cooldown}s` : null, o.daily_limit != null ? `batas=${o.daily_limit}/hari` : null].filter(Boolean).join(', ') || 'default'}`).join('\n')
            : '• tidak ada'),
      );
      return;
    }

    if (sub === 'access') {
      const v = (ctx.args[1] || '').toLowerCase();
      if (!['open', 'allowlist'].includes(v)) throw new UserError(`Pilihan: *${prefix}config access open* atau *${prefix}config access allowlist*`);
      app.repos.settings.set('access_mode', v);
      ctx.reply(v === 'open' ? '🔓 Mode akses: semua pengguna boleh.' : '🔒 Mode akses: hanya pengguna yang di-.allow (admin selalu boleh).');
      return;
    }
    if (sub === 'cmd') {
      const c = findCmd(ctx.args[1]);
      const v = parseOnOff(ctx.args[2]);
      if (v === null) throw new UserError(`Pakai: *${prefix}config cmd <nama> on|off*`);
      if (['config', 'admin', 'maintenance'].includes(c.name) && !v) throw new UserError('Command admin inti tidak boleh dinonaktifkan.');
      app.repos.commandConfig.set(c.name, { enabled: v });
      ctx.reply(`✅ ${prefix}${c.name} ${v ? 'diaktifkan' : 'dinonaktifkan'}.`);
      return;
    }
    if (sub === 'cooldown') {
      const c = findCmd(ctx.args[1]);
      const n = Number(ctx.args[2]);
      if (!Number.isInteger(n) || n < 0 || n > 3600) throw new UserError(`Pakai: *${prefix}config cooldown <nama> <detik 0-3600>*`);
      app.repos.commandConfig.set(c.name, { cooldown: n });
      ctx.reply(`✅ Cooldown ${prefix}${c.name} = ${n} detik.`);
      return;
    }
    if (sub === 'level') {
      const c = findCmd(ctx.args[1]);
      const v = (ctx.args[2] || '').toLowerCase();
      if (!['admin', 'user'].includes(v)) throw new UserError(`Pakai: *${prefix}config level <nama> admin|user*`);
      if (c.category === 'ADMIN' && v === 'user') throw new UserError('Command kategori ADMIN tidak boleh dibuka untuk pengguna biasa.');
      app.repos.commandConfig.set(c.name, { access: v });
      ctx.reply(`✅ Akses ${prefix}${c.name} = ${v}.`);
      return;
    }
    if (sub === 'reset') {
      const c = findCmd(ctx.args[1]);
      app.repos.commandConfig.reset(c.name);
      ctx.reply(`✅ Pengaturan ${prefix}${c.name} dikembalikan ke default.`);
      return;
    }
    throw new UserError(`Sub-perintah tidak dikenal. Ketik *${prefix}help config*.`);
  },
};
