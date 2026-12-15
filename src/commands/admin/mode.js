import { chatCard } from '../../utils/chatDesign.js';
import { UserError } from '../../utils/errors.js';
import { parseOnOff } from '../../utils/menu.js';
import { STYLE_PRESETS, STYLE_NAMES, CUSTOM_STYLE_MAX, getOwnerStyle, cleanCustomStyle } from '../../services/ai/styles.js';

export default {
  name: 'mode',
  aliases: ['gaya', 'modebot'],
  category: 'ADMIN',
  description: 'Atur gaya bicara AI bot untuk semua pengguna (preset atau panduan bebas dari owner)',
  usage: '.mode | .mode list | .mode <preset> | .mode custom <panduan> | .mode custom off | .mode reset',
  access: 'admin',
  cooldown: 2,
  feature: 'mode',
  async run(ctx) {
    const { settings } = ctx.app.repos;
    const p = ctx.env.COMMAND_PREFIX;
    const sub = (ctx.args[0] || 'status').toLowerCase();

    const show = (title = 'Gaya Bot Saat Ini') => {
      const { preset, custom } = getOwnerStyle(settings);
      ctx.reply(
        chatCard(
          title,
          [
            `🎭 Preset : *${preset ? `${STYLE_PRESETS[preset].label}* (${preset})` : 'default (netral)*'}`,
            `📝 Panduan owner : ${custom ? `\n_${custom.length > 300 ? `${custom.slice(0, 300)}…` : custom}_` : '_tidak ada_'}`,
            '',
            `Ganti preset : *${p}mode <nama>*  (lihat *${p}mode list*)`,
            `Panduan bebas : *${p}mode custom <tulis panduan>*`,
            `Kembalikan : *${p}mode reset*`,
            '',
            `_Coba hasilnya dengan *${p}ai halo*. Jika masih terbaca gaya lama, hapus memori dengan *${p}reset*._`,
          ].join('\n'),
          { icon: '🎭' },
        ),
      );
    };

    if (sub === 'status') return show();

    if (sub === 'list' || sub === 'daftar') {
      ctx.reply(
        chatCard(
          'Daftar Gaya Bot',
          [...STYLE_NAMES.map((n) => `• *${p}mode ${n}* — ${STYLE_PRESETS[n].label}: ${STYLE_PRESETS[n].desc}`), '', `Atau tulis sendiri: *${p}mode custom <panduan>*`, `Contoh: _${p}mode custom Kamu adalah admin toko baju "Kece". Panggil pelanggan "kak", jam buka 09.00–21.00, jangan janji diskon._`].join('\n'),
          { icon: '🎭' },
        ),
      );
      return;
    }

    if (sub === 'reset' || sub === 'default' || sub === 'netral') {
      settings.delete('bot_style');
      settings.delete('bot_style_custom');
      ctx.reply(chatCard('Gaya Direset', 'Gaya bot kembali ke default (netral). Pengguna tetap bisa memilih *.persona* sendiri.', { icon: '🎭' }));
      return;
    }

    if (sub === 'custom' || sub === 'panduan') {
      const text = cleanCustomStyle(ctx.rawArgs.replace(/^\s*\S+/, ''));
      if (!text) throw new UserError(`Tulis panduannya, contoh: *${p}mode custom jawab ramah, panggil pengguna "kak", dan akhiri dengan emoji senyum*. Hapus dengan *${p}mode custom off*.`);
      if (parseOnOff(text) === false) {
        settings.delete('bot_style_custom');
        ctx.reply(chatCard('Panduan Dihapus', 'Panduan kustom owner dihapus. Preset (jika ada) tetap berlaku.', { icon: '🎭' }));
        return;
      }
      if (text.length > CUSTOM_STYLE_MAX) throw new UserError(`Panduan terlalu panjang (${text.length} karakter). Maksimal ${CUSTOM_STYLE_MAX}.`);
      settings.set('bot_style_custom', text);
      return show('Panduan Disimpan');
    }

    if (STYLE_PRESETS[sub]) {
      settings.set('bot_style', sub);
      return show(`Gaya: ${STYLE_PRESETS[sub].label}`);
    }

    throw new UserError(`Gaya "${sub}" tidak dikenal. Lihat pilihan dengan *${p}mode list*, atau tulis panduan sendiri dengan *${p}mode custom <panduan>*.`);
  },
};
