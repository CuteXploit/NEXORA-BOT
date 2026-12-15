import fsp from 'node:fs/promises';
import path from 'node:path';
import { UserError, HttpError, isRetryableStatus } from '../../utils/errors.js';
import { retry, CircuitBreaker } from '../../utils/retry.js';
import { run } from '../../utils/exec.js';
import { withTempDir } from '../../utils/tempfiles.js';

async function httpJsonOrBuffer(fetchImpl, url, init, timeoutMs) {
  let res;
  try {
    res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new HttpError(`Jaringan gagal: ${err.message}`, { retryable: true });
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new HttpError(`HTTP ${res.status}: ${body}`, { status: res.status, retryable: isRetryableStatus(res.status), retryAfterMs: Number(res.headers.get('retry-after')) * 1000 || 0 });
  }
  return res;
}

/** Text-to-speech: provider "openai" (endpoint /audio/speech kompatibel OpenAI) atau "espeak" (lokal, gratis). */
export class TtsService {
  constructor({ env, av, quota, logger, fetchImpl = globalThis.fetch }) {
    this.env = env;
    this.av = av;
    this.quota = quota;
    this.logger = logger;
    this.fetch = fetchImpl;
    this.breaker = new CircuitBreaker({ name: 'TTS' });
  }

  get provider() {
    return this.env.TTS_PROVIDER;
  }
  get configured() {
    return this.provider !== 'none';
  }

  /** @returns {Promise<Buffer>} Ogg/Opus siap dikirim sebagai pesan suara */
  async synthesize(text, lang = 'id') {
    if (!this.configured) throw new UserError('🔊 Fitur suara belum dikonfigurasi admin (TTS_PROVIDER).');
    this.quota.assertProvider('tts');
    try {
      return await this.breaker.exec(() =>
        withTempDir(async (dir) => {
          const raw = path.join(dir, 'raw.audio');
          if (this.provider === 'openai') {
            const res = await retry(
              () =>
                httpJsonOrBuffer(
                  this.fetch,
                  `${this.env.TTS_BASE_URL.replace(/\/+$/, '')}/audio/speech`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...(this.env.TTS_API_KEY ? { Authorization: `Bearer ${this.env.TTS_API_KEY}` } : {}) },
                    body: JSON.stringify({ model: this.env.TTS_MODEL, voice: this.env.TTS_VOICE, input: text, response_format: 'mp3' }),
                  },
                  45000,
                ),
              { tries: 3 },
            );
            await fsp.writeFile(raw, Buffer.from(await res.arrayBuffer()));
          } else {
            const wav = raw + '.wav';
            // teks lewat stdin: tidak pernah menjadi argumen perintah
            await run('espeak-ng', ['-v', lang === 'en' ? 'en' : 'id', '--stdin', '-w', wav], { input: text, timeoutMs: 30000 });
            await fsp.rename(wav, raw);
          }
          const out = path.join(dir, 'out.ogg');
          await this.av.toOpus(raw, out);
          this.quota.recordProvider('tts');
          return fsp.readFile(out);
        }),
      );
    } catch (err) {
      if (err.name === 'UserError') throw err;
      this.quota.recordProvider('tts', { error: true });
      this.logger.error({ err: err.message }, 'TTS gagal');
      if (err.code === 'circuit_open') throw new UserError('🔊 Layanan suara sedang bermasalah. Coba lagi nanti.');
      if (/tidak ditemukan/.test(err.message)) throw new UserError('🔊 espeak-ng belum terpasang di server (sudo apt install espeak-ng).');
      throw new UserError('🔊 Gagal membuat suara. Coba lagi nanti.');
    }
  }
}

/** Speech-to-text lewat endpoint /audio/transcriptions kompatibel OpenAI (Whisper). */
export class SttService {
  constructor({ env, av, quota, logger, fetchImpl = globalThis.fetch }) {
    this.env = env;
    this.av = av;
    this.quota = quota;
    this.logger = logger;
    this.fetch = fetchImpl;
    this.breaker = new CircuitBreaker({ name: 'STT' });
  }

  get configured() {
    return this.env.STT_PROVIDER !== 'none';
  }

  /** @param {Buffer} buffer audio apa pun yang dibaca FFmpeg */
  async transcribe(buffer, ext = 'ogg') {
    if (!this.configured) throw new UserError('🎙️ Fitur transkripsi belum dikonfigurasi admin (STT_PROVIDER).');
    this.quota.assertProvider('stt');
    try {
      return await this.breaker.exec(() =>
        withTempDir(async (dir) => {
          const inFile = path.join(dir, `in.${ext}`);
          const wav = path.join(dir, 'in.wav');
          await fsp.writeFile(inFile, buffer);
          await this.av.toWav16k(inFile, wav);
          const wavBuf = await fsp.readFile(wav);
          const text = await retry(async () => {
            const form = new FormData();
            form.append('file', new Blob([wavBuf], { type: 'audio/wav' }), 'audio.wav');
            form.append('model', this.env.STT_MODEL);
            if (this.env.STT_LANGUAGE) form.append('language', this.env.STT_LANGUAGE);
            const res = await httpJsonOrBuffer(
              this.fetch,
              `${this.env.STT_BASE_URL.replace(/\/+$/, '')}/audio/transcriptions`,
              { method: 'POST', headers: this.env.STT_API_KEY ? { Authorization: `Bearer ${this.env.STT_API_KEY}` } : {}, body: form },
              60000,
            );
            const data = await res.json();
            return String(data.text ?? '').trim();
          }, { tries: 3 });
          this.quota.recordProvider('stt');
          return text;
        }),
      );
    } catch (err) {
      if (err.name === 'UserError') throw err;
      this.quota.recordProvider('stt', { error: true });
      this.logger.error({ err: err.message }, 'STT gagal');
      if (err.code === 'circuit_open') throw new UserError('🎙️ Layanan transkripsi sedang bermasalah. Coba lagi nanti.');
      throw new UserError('🎙️ Gagal mentranskripsikan audio. Coba lagi nanti.');
    }
  }
}
