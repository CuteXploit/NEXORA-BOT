// Chat lokal di terminal tanpa Meta/WhatsApp: npm run chat
// Perintah khusus: /as <nomor>  ganti pengirim (mis. /as admin)   /img <file>  kirim gambar
//                  /vid <file>  kirim video   /aud <file>  kirim audio   /doc <file>  kirim dokumen   /quit
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { loadEnv, ConfigError } from '../src/config/env.js';
import { createApp, startServices, stopServices } from '../src/bootstrap.js';
import { ConsoleAdapter } from '../src/adapters/console.js';

let env;
try {
  process.env.ADAPTER = 'console';
  env = loadEnv();
} catch (err) {
  if (!(err instanceof ConfigError)) throw err;
  // tanpa .env pun boleh: pakai nilai sementara supaya bisa mencoba bot
  env = loadEnv({ ADMIN_NUMBERS: '6281000000001', ADMIN_API_TOKEN: 'chat-lokal-token-1234567890', ADAPTER: 'console', ...process.env }, { loadDotenv: false });
  console.log('(.env belum lengkap — memakai pengaturan sementara untuk chat lokal)');
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wabot-chat-'));
const adapter = new ConsoleAdapter({ outDir: path.join(dir, 'out'), interactive: false });
const app = await createApp({ env, adapter, dbPath: path.join(dir, 'chat.db'), root: dir });
startServices(app, { schedulers: false });
app.outbox.start(100);

const admin = env.ADMIN_NUMBERS[0];
let me = '6285000000001';
let n = 0;
const mid = () => `chat-${++n}`;
console.log(`\nChat lokal (${env.BOT_NAME}). Anda: ${me}. Admin: ${admin} (ketik /as admin). Ketik ${env.COMMAND_PREFIX}menu. Keluar: /quit\n`);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
rl.prompt();
rl.on('line', async (line) => {
  const t = line.trim();
  try {
    if (t === '/quit') return rl.close();
    if (t.startsWith('/as ')) {
      const who = t.slice(4).trim();
      me = who === 'admin' ? admin : who.replace(/\D/g, '');
      console.log(`Sekarang berbicara sebagai ${me}`);
    } else if (/^\/(img|vid|aud|doc) /.test(t)) {
      const [cmd, ...rest] = t.split(' ');
      const file = rest.join(' ');
      const type = { '/img': 'image', '/vid': 'video', '/aud': 'audio', '/doc': 'document' }[cmd];
      const id = mid();
      const buffer = fs.readFileSync(file);
      adapter.registerMedia(id, { buffer, mime: 'application/octet-stream' });
      const caption = (await new Promise((r) => rl.question('caption (mis. .sticker, boleh kosong): ', r))).trim();
      app.inbound.accept({ id: `wamid.${id}`, from: me, name: 'Penguji', timestamp: Date.now(), type, text: caption, caption, mediaId: id, mime: 'application/octet-stream', filename: path.basename(file), replyTo: null });
    } else if (t) {
      app.inbound.accept({ id: `wamid.chat-${Date.now()}-${++n}`, from: me, name: 'Penguji', timestamp: Date.now(), type: 'text', text: t, replyTo: null });
    }
    await app.inbound.drain(30000);
  } catch (err) {
    console.error('error:', err.message);
  }
  setTimeout(() => rl.prompt(), 400);
});
rl.on('close', async () => {
  await stopServices(app);
  app.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(0);
});
