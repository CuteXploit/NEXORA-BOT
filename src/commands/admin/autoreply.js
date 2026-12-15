import { parseOnOff } from '../../utils/menu.js';
import { chatCard } from '../../utils/chatDesign.js';

const PRIVATE_WORDS = ['pribadi', 'private', 'pm', 'dm'];

export default {
  name: 'autoreply',
  aliases: ['auto reply'],
  category: 'ADMIN',
  description: 'Atur AI yang membalas otomatis: di grup (per grup) dan di chat pribadi (semua pengguna)',
  usage: '.autoreply on|off|status (grup) | .autoreply all on|off|status (semua grup) | .autoreply pribadi on|off|status',
  access: 'admin',
  cooldown: 2,
  feature: 'autoreply',
  async run(ctx) {
    const { repos } = ctx.app;
    const p = ctx.env.COMMAND_PREFIX;
    const first = (ctx.args[0] || '').toLowerCase();

    // ---- semua grup: pengaturan global ----
    if (['all', 'semua', 'global'].includes(first)) {
      const arg = (ctx.args[1] || 'status').toLowerCase();
      const current = repos.settings.getBool('autoreply_groups', false);
      if (arg === 'status') {
        ctx.reply(chatCard('Auto-Reply Semua Grup', `Default semua grup: *${current ? '🟢 AKTIF' : '🔴 MATI'}*\n\nAktifkan semua: *${p}autoreply all on*\nMatikan semua: *${p}autoreply all off*\n\nPengaturan per grup bisa diubah dengan *${p}autoreply on|off* di grup tersebut.`, { icon: '🌐' }));
        return;
      }
      const value = parseOnOff(arg);
      if (value === null) {
        ctx.reply(chatCard('Format Perintah', `• *${p}autoreply all on*\n• *${p}autoreply all off*\n• *${p}autoreply all status*`, { icon: '💡' }));
        return;
      }
      if (value && (!ctx.app.ai.configured || !ctx.app.ai.globalEnabled)) {
        ctx.reply(chatCard('AI Belum Siap', 'Pastikan provider AI sudah dikonfigurasi dan AI global aktif dengan *.ai global on*.', { icon: '⚠️' }));
        return;
      }
      repos.settings.setBool('autoreply_groups', value);
      // Bersihkan override lama agar perintah all benar-benar berlaku untuk seluruh grup.
      for (const pref of repos.ai.prefs.all(0)) {
        if (pref.key === 'auto_reply' && pref.chat_key !== 'default') repos.ai.prefs.delete(0, 'auto_reply', pref.chat_key);
      }
      ctx.reply(chatCard(value ? 'Auto-Reply Semua Grup Aktif' : 'Auto-Reply Semua Grup Mati', value
        ? `🟢 Auto-reply sekarang aktif sebagai pengaturan bawaan untuk semua grup. Kamu tetap bisa mematikan grup tertentu dengan *${p}autoreply off* di grup itu.`
        : `🔴 Auto-reply dimatikan untuk semua grup. Kamu bisa mengaktifkan grup tertentu dengan *${p}autoreply on* di grup itu.`, { icon: '🌐' }));
      return;
    }

    // ---- chat pribadi (pengaturan global, bisa dipakai admin di chat mana pun) ----
    if (PRIVATE_WORDS.includes(first) || (!ctx.msg.isGroup && !ctx.args.length)) {
      const arg = PRIVATE_WORDS.includes(first) ? (ctx.args[1] || 'status').toLowerCase() : 'status';
      const current = ctx.app.ai.privateAutoReply;
      if (arg === 'status') {
        ctx.reply(
          chatCard(
            'Auto-Reply Chat Pribadi',
            `Status : *${current ? '🟢 AKTIF' : '🔴 MATI'}*\n${current ? 'Pesan biasa (bukan perintah) di chat pribadi dijawab AI otomatis.' : 'AI hanya menjawab lewat perintah *' + p + 'ai <pertanyaan>*.'}\n\nAktifkan : *${p}autoreply pribadi on*\nMatikan  : *${p}autoreply pribadi off*\n\n_Pengguna bisa mematikannya untuk dirinya sendiri dengan *${p}ai off*. Di grup, atur per grup dengan *${p}autoreply on|off*._`,
            { icon: '🤖' },
          ),
        );
        return;
      }
      const value = parseOnOff(arg);
      if (value === null) {
        ctx.reply(chatCard('Format Perintah', `• *${p}autoreply pribadi on*\n• *${p}autoreply pribadi off*\n• *${p}autoreply pribadi status*`, { icon: '💡' }));
        return;
      }
      if (value && !ctx.app.ai.configured) {
        ctx.reply(chatCard('AI Belum Siap', 'Provider AI belum dikonfigurasi. Periksa pengaturan provider di file .env.', { icon: '⚠️' }));
        return;
      }
      repos.settings.setBool('autoreply_private', value);
      ctx.reply(
        chatCard(
          value ? 'Auto-Reply Pribadi Aktif' : 'Auto-Reply Pribadi Mati',
          value
            ? `🟢 Pesan biasa di chat pribadi sekarang dijawab AI otomatis (kecuali pengguna yang memilih *${p}ai off*).${ctx.app.ai.globalEnabled ? '' : `\n\n⚠️ AI global sedang mati, jadi belum ada balasan sampai *${p}ai global on*.`}\n\nPesan yang diproses dikirim ke layanan AI.`
            : `🔴 Bot tidak lagi membalas otomatis di chat pribadi. Perintah seperti *${p}ai pertanyaan* dan semua fitur lain tetap berjalan.`,
          { icon: '🤖' },
        ),
      );
      return;
    }

    // ---- grup ----
    if (!ctx.msg.isGroup) {
      ctx.reply(chatCard('Khusus Grup', `Untuk grup, jalankan perintah ini di dalam grup. Untuk chat pribadi pakai *${p}autoreply pribadi on|off*.`, { icon: '⚠️' }));
      return;
    }
    const chatKey = ctx.msg.chatId;
    const groupOverride = repos.ai.prefs.get(0, 'auto_reply', null, chatKey);
    const current = groupOverride === null ? repos.settings.getBool('autoreply_groups', false) : groupOverride === '1';
    const arg = first || 'status';
    if (arg === 'status') {
      ctx.reply(chatCard('AI Auto-Reply', `Status grup : *${current ? '🟢 AKTIF' : '🔴 MATI'}*\n\nAktifkan : *${p}autoreply on*\nMatikan  : *${p}autoreply off*`, { icon: '🤖' }));
      return;
    }
    const value = parseOnOff(arg);
    if (value === null) {
      ctx.reply(chatCard('Format Perintah', `Gunakan salah satu:\n• *${p}autoreply on*\n• *${p}autoreply off*\n• *${p}autoreply status*\n• *${p}autoreply pribadi on|off*\n• *${p}autoreply all on|off|status*`, { icon: '💡' }));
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
      ? `🟢 AI sekarang dapat ikut menanggapi percakapan teks di grup ini.\n\nGunakan *${p}autoreply off* kapan saja untuk menonaktifkannya. Pesan yang diproses akan dikirim ke layanan AI.`
      : `🔴 AI tidak akan lagi membalas percakapan secara otomatis di grup ini.\n\nPerintah AI manual seperti *${p}ai pertanyaan* tetap bisa digunakan.`, { icon: '🤖' }));
  },
};
