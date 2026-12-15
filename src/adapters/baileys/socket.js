import fs from 'node:fs';

/**
 * Pabrik socket Baileys sungguhan. Dipisah dari WaConnection agar manajer koneksi
 * bisa diuji dengan socket palsu, dan agar Baileys (berat) baru dimuat saat dibutuhkan.
 *
 * Sesi autentikasi disimpan di `authDir` (multi-file auth state). Folder ini berisi
 * kunci enkripsi akun WhatsApp: izin 0700, jangan di-commit, jangan disajikan lewat web.
 */
export async function createBaileysSocket({ authDir, logger }) {
  const B = await import('@whiskeysockets/baileys');
  const makeWASocket = B.default ?? B.makeWASocket;

  fs.mkdirSync(authDir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(authDir, 0o700);
  } catch {
    /* sistem berkas tanpa izin POSIX */
  }
  const { state, saveCreds } = await B.useMultiFileAuthState(authDir);

  // Versi protokol WhatsApp Web terbaru; jika tidak terjangkau, pakai versi bawaan Baileys.
  let version;
  try {
    const r = await B.fetchLatestBaileysVersion({ signal: AbortSignal.timeout(5000) });
    if (!r.error && Array.isArray(r.version)) version = r.version;
  } catch {
    /* pakai versi bawaan */
  }

  // Log Baileys hanya level warn dan tetap melewati penyamar log milik bot.
  const blog = logger.child({ mod: 'baileys' }, { level: 'warn' });
  const sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: { creds: state.creds, keys: B.makeCacheableSignalKeyStore(state.keys, blog) },
    logger: blog,
    browser: B.Browsers.macOS('Chrome'),
    markOnlineOnConnect: false, // jangan mengganti notifikasi di HP pemilik
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
    getMessage: async () => undefined,
  });
  sock.ev.on('creds.update', saveCreds);

  return { sock, newId: () => B.generateMessageIDV2(sock.user?.id) };
}
