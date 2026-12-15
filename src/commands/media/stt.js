import { parseOnOff } from '../../utils/menu.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'stt',
  aliases: ['transkrip', 'transcribe'],
  category: 'MEDIA',
  description: 'Transkripsi voice note/audio menjadi teks. ".stt auto on" = otomatis untuk setiap voice note',
  usage: '.stt (balas voice note) | .stt auto on|off',
  cooldown: 5,
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;

    if (!ctx.auto && (ctx.args[0] || '').toLowerCase() === 'auto') {
      const v = parseOnOff(ctx.args[1]);
      if (v === null) {
        ctx.reply(`Transkrip otomatis saat ini: *${user.stt_auto ? 'aktif' : 'mati'}*. Ubah dengan *${prefix}stt auto on* atau *${prefix}stt auto off*.`);
        return;
      }
      if (v && !app.stt.configured) throw new UserError('🎙️ Fitur transkripsi belum dikonfigurasi admin (STT_PROVIDER).');
      app.repos.users.update(user.id, { stt_auto: v ? 1 : 0 });
      ctx.reply(v ? '🎙️ Transkrip otomatis *aktif*: setiap voice note Anda akan dibalas teksnya.' : '🎙️ Transkrip otomatis *dimatikan*.');
      return;
    }

    const media = await ctx.getMedia({ kinds: ['audio', 'video'] });
    const text = await app.stt.transcribe(media.buffer, media.ext || 'ogg');
    ctx.reply(text ? `🎙️ *Transkrip:*\n${text}` : '🎙️ Tidak ada ucapan yang terdeteksi pada audio ini.');
  },
};
