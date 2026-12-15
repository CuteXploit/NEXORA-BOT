// Konstanta global. Angka batas WhatsApp Cloud API diambil dari dokumentasi Meta;
// cek ulang berkala di https://developers.facebook.com/docs/whatsapp/cloud-api

export const CATEGORIES = ['MAIN', 'AI', 'GAME', 'STIKER', 'MEDIA', 'TOOLS', 'PRIVASI', 'ADMIN'];

export const MB = 1024 * 1024;
export const KB = 1024;

export const WA_LIMITS = Object.freeze({
  textBody: 4096,
  interactiveBody: 1024,
  caption: 1024,
  buttons: 3,
  buttonTitle: 20,
  listRows: 10,
  listRowTitle: 24,
  listRowDesc: 72,
  listButton: 20,
  sectionTitle: 24,
  imageBytes: 5 * MB,
  audioBytes: 16 * MB,
  videoBytes: 16 * MB,
  documentBytes: 100 * MB,
  stickerSize: 512,
  stickerStaticBytes: 100 * KB,
  stickerAnimatedBytes: 500 * KB,
  stickerMaxSeconds: 6,
  serviceWindowMs: 24 * 60 * 60 * 1000,
});

// Kata yang dianggap permintaan berhenti (dicocokkan dengan seluruh isi pesan).
export const OPT_OUT_WORDS = ['stop', 'berhenti', 'unsubscribe', 'stop bot', 'berhenti berlangganan'];

export const PERSONAS = ['asisten', 'guru', 'penulis', 'santai'];

export const MEDIA_RECENT_MS = 10 * 60 * 1000; // media terakhir dianggap "baru" selama 10 menit

export const FEATURE_DEFAULT_LIMITS = Object.freeze({
  // batas harian per pengguna (0 = tanpa batas). Admin bisa ubah lewat .setlimit
  ai: 30,
  tts: 20,
  stt: 20,
  ocr: 30,
  sticker: 60,
  compress: 30,
  summarize: 15,
  translate: 30,
  remind: 50,
});
