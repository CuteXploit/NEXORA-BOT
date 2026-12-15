// Pemeriksaan konfigurasi tanpa menyalakan bot: npm run check
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, ConfigError } from '../src/config/env.js';
import { run } from '../src/utils/exec.js';

const ok = (s) => console.log(`  ✅ ${s}`);
const warn = (s) => console.log(`  ⚠️  ${s}`);
const bad = (s) => {
  console.log(`  ❌ ${s}`);
  failed = true;
};
let failed = false;

console.log('\nPemeriksaan konfigurasi bot\n');
let env;
try {
  env = loadEnv();
  ok('File .env terbaca dan semua isian wajib valid');
} catch (err) {
  if (err instanceof ConfigError) console.log(err.message);
  else console.log(err);
  process.exit(1);
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
nodeMajor >= 20 ? ok(`Node.js ${process.versions.node}`) : bad(`Node.js ${process.versions.node} terlalu lama (butuh ≥ 20)`);

for (const [bin, args, need] of [
  ['ffmpeg', ['-version'], 'stiker animasi, kompres video, konversi audio/video'],
  ['ffprobe', ['-version'], '.mediainfo'],
]) {
  await run(bin, args, { timeoutMs: 8000 }).then(
    () => ok(`${bin} terpasang`),
    () => bad(`${bin} tidak ditemukan — dibutuhkan untuk: ${need} (Ubuntu/WSL: sudo apt install ffmpeg)`),
  );
}
if (env.TTS_PROVIDER === 'espeak') {
  await run('espeak-ng', ['--version'], { timeoutMs: 8000 }).then(() => ok('espeak-ng terpasang'), () => bad('TTS_PROVIDER=espeak tetapi espeak-ng tidak ada (sudo apt install espeak-ng)'));
}

if (env.ADAPTER === 'cloud') ok('ADAPTER=cloud (WhatsApp Cloud API resmi)');
else if (env.ADAPTER === 'baileys') {
  ok('ADAPTER=baileys (WhatsApp Web via QR)');
  const sessionFile = path.resolve(env.ROOT, env.WA_AUTH_DIR, 'creds.json');
  fs.existsSync(sessionFile)
    ? ok(`Sesi WhatsApp tersimpan di ${env.WA_AUTH_DIR} (tidak perlu scan QR lagi)`)
    : warn('Belum ada sesi WhatsApp — jalankan npm start, buka dashboard, lalu scan QR');
  try {
    await import('@whiskeysockets/baileys');
    ok('Library Baileys dapat dimuat');
  } catch (err) {
    bad(`Baileys gagal dimuat: ${err.message} (jalankan npm install)`);
  }
} else warn('ADAPTER=console — bot belum terhubung ke WhatsApp (mode simulasi)');
if (env.ADAPTER === 'cloud') {
  if (env.WA_ACCESS_TOKEN && env.WA_PHONE_NUMBER_ID) {
    const { CloudApiAdapter } = await import('../src/adapters/cloudApi.js');
    const h = await new CloudApiAdapter({ env, logger: { warn() {}, info() {}, error() {}, debug() {} } }).health();
    h.ok ? ok(`Token dan Phone Number ID diterima Meta (${h.number ?? '-'}, kualitas ${h.quality ?? '-'})`) : bad(`Meta menolak kredensial atau tidak terjangkau: ${h.error}`);
  }
}

env.AI_BASE_URL && env.AI_MODEL ? ok(`AI dikonfigurasi (model ${env.AI_MODEL})`) : warn('AI belum dikonfigurasi (AI_BASE_URL/AI_MODEL kosong) — fitur AI/ringkas/terjemah AI nonaktif');
env.TTS_PROVIDER !== 'none' ? ok(`TTS: ${env.TTS_PROVIDER}`) : warn('TTS nonaktif (TTS_PROVIDER=none)');
env.STT_PROVIDER !== 'none' ? ok(`STT: ${env.STT_PROVIDER}`) : warn('STT nonaktif (STT_PROVIDER=none)');

try {
  fs.mkdirSync(path.resolve(env.ROOT, 'data'), { recursive: true });
  fs.accessSync(path.resolve(env.ROOT, 'data'), fs.constants.W_OK);
  ok('Folder data/ bisa ditulis');
} catch {
  bad('Folder data/ tidak bisa ditulis');
}

try {
  const mode = fs.statSync(path.resolve(env.ROOT, '.env')).mode & 0o077;
  mode ? warn('Izin .env terlalu longgar — jalankan: chmod 600 .env') : ok('Izin .env aman (600)');
} catch {
  /* .env mungkin berasal dari variabel lingkungan */
}

console.log(failed ? '\n❌ Ada masalah yang perlu diperbaiki di atas.\n' : '\n✅ Siap dijalankan: npm start (atau pm2 start ecosystem.config.cjs)\n');
process.exit(failed ? 1 : 0);
