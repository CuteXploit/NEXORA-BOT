// Teks sistem dua bahasa (id/en). Deskripsi command di menu tetap bahasa Indonesia.
const S = {
  id: {
    welcome:
      '👋 Halo{name}! Saya *{bot}*, {purpose}.\n\n' +
      '• Ketik *.menu* untuk melihat semua fitur.\n' +
      '• Ketik *.start* jika mau menerima pengingat dari bot.\n' +
      '• Ketik *.stop* (atau kirim "berhenti") kapan saja untuk berhenti menerima pesan yang bot mulai sendiri.\n' +
      '• Data Anda bisa diekspor dengan *.mydata* dan dihapus dengan *.deletemydata*.',
    unknown_command: 'Perintah *{cmd}* tidak dikenal. Ketik *.menu* untuk daftar perintah.',
    admin_only: '🚫 Perintah ini khusus admin.',
    banned: '🚫 Akun Anda dibatasi dan tidak bisa memakai bot ini.',
    maintenance: '🛠️ Bot sedang dalam perawatan. Silakan coba lagi nanti.',
    not_allowed: '🔒 Bot ini hanya untuk pengguna yang sudah diizinkan admin. Hubungi pemilik bot lewat *.owner*.',
    rate_limited: '⏳ Terlalu banyak pesan. Tunggu sebentar lalu coba lagi.',
    cooldown: '⏳ Tunggu {s} detik sebelum memakai *{cmd}* lagi.',
    dup_warn: '🔁 Pesan yang sama berulang. Pesan identik berikutnya akan diabaikan.',
    no_media: 'Kirim atau balas gambar/video/stiker/audio/dokumen yang dimaksud, lalu ulangi perintah ini.',
    media_hint: 'Media diterima. Untuk memprosesnya, kirim ulang dengan caption perintah (mis. *.sticker*) atau balas media ini dengan perintah. Ketik *.menu* untuk daftar.',
    opted_in: '✅ Anda sekarang menerima pesan yang bot mulai sendiri (pengingat). Kirim *.stop* kapan saja untuk berhenti.',
    opted_out: '🛑 Baik, Anda tidak akan menerima pesan yang bot mulai sendiri. Bot tetap membalas jika Anda yang menulis. Kirim *.start* untuk mengaktifkan lagi.',
    quota_exceeded: '📊 Kuota harian fitur *{feature}* Anda habis ({used}/{limit}). Coba lagi besok.',
    ai_auto_note: '🤖 Pesan biasa Anda (bukan perintah) akan dijawab AI secara otomatis, dan teksnya dikirim ke layanan AI. Ketik *.ai off* untuk mematikannya, *.ai on* untuk menyalakan lagi.',
    ai_off_global: '🤖 Fitur AI sedang dimatikan oleh admin.',
    ai_unconfigured: '🤖 Fitur AI belum dikonfigurasi oleh admin.',
    error_generic: '⚠️ Maaf, terjadi kesalahan saat memproses permintaan Anda. Admin sudah dicatat. Coba lagi sebentar lagi.',
    lang_set: '🌐 Bahasa balasan diatur ke Indonesia.',
    feature_disabled: '⛔ Fitur *{cmd}* sedang dinonaktifkan admin.',
  },
  en: {
    welcome:
      '👋 Hi{name}! I am *{bot}*, a WhatsApp assistant: AI, stickers, media tools, reminders and daily utilities.\n\n' +
      '• Type *.menu* to see every feature.\n' +
      '• Type *.start* if you want to receive reminders from the bot.\n' +
      '• Type *.stop* (or send "stop") any time to stop messages the bot starts by itself.\n' +
      '• Export your data with *.mydata*, delete it with *.deletemydata*.',
    unknown_command: 'Command *{cmd}* is unknown. Type *.menu* for the list.',
    admin_only: '🚫 This command is admin only.',
    banned: '🚫 Your account is restricted from using this bot.',
    maintenance: '🛠️ The bot is under maintenance. Please try again later.',
    not_allowed: '🔒 This bot is limited to users approved by the admin. Contact the owner with *.owner*.',
    rate_limited: '⏳ Too many messages. Please wait a moment and try again.',
    cooldown: '⏳ Wait {s} seconds before using *{cmd}* again.',
    dup_warn: '🔁 Repeated identical message. Further identical messages will be ignored.',
    no_media: 'Send or reply to the image/video/sticker/audio/document you mean, then repeat this command.',
    media_hint: 'Media received. To process it, resend it with a command caption (e.g. *.sticker*) or reply to it with a command. Type *.menu* for the list.',
    opted_in: '✅ You will now receive messages the bot starts itself (reminders). Send *.stop* any time to stop.',
    opted_out: '🛑 Okay, you will not receive messages the bot starts itself. The bot still replies when you write. Send *.start* to enable again.',
    quota_exceeded: '📊 Your daily quota for *{feature}* is used up ({used}/{limit}). Try again tomorrow.',
    ai_auto_note: '🤖 Your normal messages (not commands) will be answered by AI automatically, and their text is sent to the AI service. Type *.ai off* to turn this off, *.ai on* to turn it back on.',
    ai_off_global: '🤖 The AI feature is turned off by the admin.',
    ai_unconfigured: '🤖 The AI feature has not been configured by the admin.',
    error_generic: '⚠️ Sorry, something went wrong. The admin has been notified. Please try again shortly.',
    lang_set: '🌐 Reply language set to English.',
    feature_disabled: '⛔ Feature *{cmd}* is disabled by the admin.',
  },
};

export function t(lang, key, vars = {}) {
  const dict = S[lang] || S.id;
  let s = dict[key] ?? S.id[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export const LANGS = Object.keys(S);
