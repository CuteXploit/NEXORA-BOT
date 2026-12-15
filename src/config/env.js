import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

const emptyToUndef = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const str = (def) => z.preprocess(emptyToUndef, z.string().default(def));
const optStr = z.preprocess(emptyToUndef, z.string().optional());
const num = (def, min = 0) =>
  z.preprocess(emptyToUndef, z.coerce.number({ invalid_type_error: 'harus berupa angka' }).min(min).default(def));
const bool = (def) =>
  z.preprocess(
    (v) => {
      v = emptyToUndef(v);
      if (v === undefined) return undefined;
      if (typeof v === 'boolean') return v;
      return ['1', 'true', 'yes', 'ya', 'on'].includes(String(v).trim().toLowerCase());
    },
    z.boolean().default(def),
  );

const numberList = z.preprocess(
  (v) => {
    v = emptyToUndef(v);
    if (v === undefined) return undefined;
    return String(v)
      .split(',')
      .map((s) => s.replace(/\D/g, ''))
      .filter(Boolean);
  },
  z.array(z.string().min(8, 'nomor terlalu pendek (pakai format 628123456789)').max(15)).min(1, 'minimal satu nomor admin'),
);

const schema = z.object({
  NODE_ENV: str('development'),
  PORT: num(3000, 0),
  HOST: optStr, // alamat bind server HTTP; default 127.0.0.1 untuk ADAPTER=baileys
  ADAPTER: z.preprocess(emptyToUndef, z.enum(['console', 'cloud', 'baileys']).default('console')),
  BOT_NAME: str('Asisten Bot'),
  BOT_PURPOSE: str('asisten WhatsApp: AI, stiker, konversi media, pengingat, dan alat bantu harian'),
  BOT_TZ: str('Asia/Jakarta'),
  COMMAND_PREFIX: str('.'),
  DB_PATH: str('data/bot.db'),
  LOG_LEVEL: str('info'),
  LOG_RETENTION_DAYS: num(14, 1),

  ADMIN_NUMBERS: numberList,
  ADMIN_API_TOKEN: z
    .string({ required_error: 'wajib diisi' })
    .min(16, 'minimal 16 karakter (buat dengan: openssl rand -hex 24)'),

  // --- WhatsApp Cloud API ---
  GRAPH_API_VERSION: str('v25.0'),
  WA_PHONE_NUMBER_ID: optStr,
  WA_ACCESS_TOKEN: optStr,
  WA_APP_SECRET: optStr,
  WA_VERIFY_TOKEN: optStr,
  WA_BUSINESS_NUMBER: optStr, // nomor bot sendiri (angka saja), dipakai mengabaikan pesan dari diri sendiri
  WA_TEMPLATE_LANG: str('id'),
  WA_TEMPLATE_REMINDER: str('bot_reminder'), // template 1 variabel {{1}} = isi pengingat
  WA_TEMPLATE_BROADCAST: str('bot_broadcast'), // template 1 variabel {{1}} = isi pesan
  WA_TEMPLATE_ALERT: optStr, // template 1 variabel {{1}} untuk notifikasi admin di luar jendela 24 jam

  // --- WhatsApp Web / Baileys (ADAPTER=baileys) ---
  WA_AUTH_DIR: str('data/wa-session'), // sesi login WhatsApp (rahasia! jangan di-commit / dibagikan)
  WA_AUTO_CONNECT: bool(true), // sambung otomatis saat bot menyala jika sesi tersimpan ada
  WA_SELF_CHAT: bool(true), // terima pesan dari chat "Kirim pesan ke diri sendiri" (uji dengan HP sendiri)
  WA_MAX_MESSAGE_AGE_SEC: num(600, 0), // abaikan pesan lebih tua dari ini (0 = tidak dibatasi)

  // --- Akses & batas ---
  ACCESS_MODE: z.preprocess(emptyToUndef, z.enum(['open', 'allowlist']).default('open')),
  RATE_USER_PER_MIN: num(20, 1),
  RATE_GLOBAL_PER_MIN: num(300, 1),
  MESSAGE_RETENTION_DAYS: num(30, 1),
  MAX_CONCURRENT_JOBS: num(2, 1),
  JOB_TIMEOUT_MS: num(60000, 1000),
  MAX_DOWNLOAD_MB: num(25, 1),
  OUTBOX_RATE_PER_SEC: num(8, 1),
  OUTBOX_MAX_ATTEMPTS: num(6, 1),
  MEMORY_ALERT_MB: num(600, 50),
  OUTBOX_ALERT_PENDING: num(200, 1),
  BACKUP_RETENTION_DAYS: num(7, 1),
  BACKUP_CRON: str('0 3 * * *'),

  // --- AI (endpoint kompatibel OpenAI) ---
  AI_BASE_URL: optStr,
  AI_API_KEY: optStr,
  AI_MODEL: optStr,
  AI_VISION: bool(false),
  AI_MAX_INPUT_CHARS: num(2000, 50),
  AI_MAX_OUTPUT_TOKENS: num(700, 50),
  AI_USER_DAILY_QUOTA: num(30, 0),
  AI_GLOBAL_DAILY_LIMIT: num(0, 0), // 0 = tidak dibatasi di sisi bot
  AI_MEMORY_MAX_TOKENS: num(2000, 200),
  AI_MEMORY_TTL_HOURS: num(24, 1),
  AI_TIMEOUT_MS: num(45000, 1000),

  // --- TTS / STT / OCR ---
  TTS_PROVIDER: z.preprocess(emptyToUndef, z.enum(['none', 'openai', 'espeak']).default('none')),
  TTS_BASE_URL: optStr,
  TTS_API_KEY: optStr,
  TTS_MODEL: str('tts-1'),
  TTS_VOICE: str('alloy'),
  TTS_DAILY_LIMIT: num(0, 0),
  STT_PROVIDER: z.preprocess(emptyToUndef, z.enum(['none', 'openai']).default('none')),
  STT_BASE_URL: optStr,
  STT_API_KEY: optStr,
  STT_MODEL: str('whisper-1'),
  STT_LANGUAGE: optStr,
  STT_DAILY_LIMIT: num(0, 0),
  OCR_LANGS: str('ind+eng'),
  OCR_LANG_PATH: optStr,

  // --- Utilitas ---
  CURRENCY_API_URL: str('https://open.er-api.com/v6/latest/{base}'),
  OPEN_METEO_GEOCODING_URL: str('https://geocoding-api.open-meteo.com/v1/search'),
  OPEN_METEO_FORECAST_URL: str('https://api.open-meteo.com/v1/forecast'),
});

function crossChecks(env, issues) {
  if (env.ADAPTER === 'cloud') {
    for (const k of ['WA_PHONE_NUMBER_ID', 'WA_ACCESS_TOKEN', 'WA_APP_SECRET', 'WA_VERIFY_TOKEN']) {
      if (!env[k]) issues.push(`${k}: wajib diisi saat ADAPTER=cloud (lihat README bagian "Menyiapkan Meta")`);
    }
  }
  if (env.AI_BASE_URL && !env.AI_MODEL) issues.push('AI_MODEL: wajib diisi jika AI_BASE_URL diisi');
  if (env.TTS_PROVIDER === 'openai' && !env.TTS_BASE_URL) issues.push('TTS_BASE_URL: wajib diisi jika TTS_PROVIDER=openai');
  if (env.STT_PROVIDER === 'openai' && !env.STT_BASE_URL) issues.push('STT_BASE_URL: wajib diisi jika STT_PROVIDER=openai');
  if (env.COMMAND_PREFIX.length !== 1) issues.push('COMMAND_PREFIX: harus tepat satu karakter, misalnya "."');
  try {
    new Intl.DateTimeFormat('en', { timeZone: env.BOT_TZ });
  } catch {
    issues.push(`BOT_TZ: zona waktu "${env.BOT_TZ}" tidak dikenal (contoh: Asia/Jakarta)`);
  }
}

/**
 * Membaca dan memvalidasi konfigurasi. Melempar ConfigError dengan pesan yang
 * jelas (bahasa Indonesia) jika ada yang kurang.
 * @param {object} source  objek env (default process.env)
 * @param {{envFile?: string, loadDotenv?: boolean}} opts
 */
export function loadEnv(source = process.env, opts = {}) {
  const envFile = opts.envFile ?? path.resolve(process.cwd(), '.env');
  let merged = { ...source };
  let fileMissing = false;
  if (opts.loadDotenv !== false && source === process.env) {
    if (fs.existsSync(envFile)) {
      const parsed = dotenv.parse(fs.readFileSync(envFile));
      // nilai yang sudah ada di environment menang atas file .env
      merged = { ...parsed, ...source };
    } else {
      fileMissing = true;
    }
  }

  const result = schema.safeParse(merged);
  const issues = [];
  if (!result.success) {
    for (const i of result.error.issues) {
      const key = i.path.join('.') || '(umum)';
      const msg = i.message === 'Required' ? 'wajib diisi' : i.message;
      issues.push(`${key}: ${msg}`);
    }
  } else {
    crossChecks(result.data, issues);
  }

  if (issues.length) {
    const lines = [
      'Konfigurasi bot belum lengkap atau salah:',
      ...issues.map((s) => `  - ${s}`),
      '',
      fileMissing
        ? 'File .env tidak ditemukan. Jalankan: cp .env.example .env && chmod 600 .env, lalu isi nilainya.'
        : 'Periksa file .env (contoh lengkap ada di .env.example).',
    ];
    throw new ConfigError(lines.join('\n'));
  }

  const env = result.data;
  env.SECRETS = Object.entries(merged)
    .filter(([k, v]) => /TOKEN|SECRET|KEY|PASSWORD/i.test(k) && typeof v === 'string' && v.length >= 6)
    .map(([, v]) => v);
  env.ROOT = process.cwd();
  return Object.freeze(env);
}

export function isAdminNumber(env, number) {
  return env.ADMIN_NUMBERS.includes(String(number));
}
