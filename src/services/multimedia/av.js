import fsp from 'node:fs/promises';
import { run } from '../../utils/exec.js';
import { UserError } from '../../utils/errors.js';

const BASE = ['-hide_banner', '-loglevel', 'error', '-y', '-threads', '2'];

/** Pembungkus FFmpeg/FFprobe: argumen selalu array, tanpa shell, dengan timeout. */
export class AvService {
  constructor({ jobs, timeoutMs = 60000, logger }) {
    this.jobs = jobs;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
  }

  #ffmpeg(args, timeoutMs) {
    return this.jobs.run(() => run('ffmpeg', [...BASE, ...args], { timeoutMs: timeoutMs ?? this.timeoutMs }));
  }

  async probe(file) {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { timeoutMs: 20000 });
    return JSON.parse(stdout);
  }

  async duration(file) {
    try {
      const p = await this.probe(file);
      const d = parseFloat(p.format?.duration);
      return Number.isFinite(d) ? d : 0;
    } catch {
      return 0;
    }
  }

  async hasVideo(file) {
    try {
      const p = await this.probe(file);
      return p.streams?.some((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1) ?? false;
    } catch {
      return false;
    }
  }

  async hasAudio(file) {
    try {
      const p = await this.probe(file);
      return p.streams?.some((s) => s.codec_type === 'audio') ?? false;
    } catch {
      return false;
    }
  }

  /** Audio dari video (atau konversi audio) ke mp3. */
  async extractAudio(inFile, outFile) {
    if (!(await this.hasAudio(inFile))) throw new UserError('File ini tidak punya jalur audio.');
    await this.#ffmpeg(['-i', inFile, '-vn', '-c:a', 'libmp3lame', '-q:a', '4', outFile]);
  }

  /** Ke Ogg/Opus mono: format pesan suara WhatsApp. */
  async toOpus(inFile, outFile) {
    await this.#ffmpeg(['-i', inFile, '-vn', '-c:a', 'libopus', '-b:a', '32k', '-ar', '48000', '-ac', '1', '-application', 'voip', outFile]);
  }

  /** Ke WAV 16 kHz mono (untuk STT). */
  async toWav16k(inFile, outFile) {
    await this.#ffmpeg(['-i', inFile, '-vn', '-ar', '16000', '-ac', '1', outFile]);
  }

  /**
   * Kompres video mendekati targetBytes dengan bitrate rata-rata; ulangi dengan bitrate lebih rendah
   * bila hasil masih melebihi target. Preset veryfast agar cepat.
   */
  async compressVideo(inFile, outFile, { targetBytes = 15.5 * 1024 * 1024 } = {}) {
    const dur = await this.duration(inFile);
    if (!dur) throw new UserError('Durasi video tidak terbaca; file mungkin rusak.');
    const audioBps = 64000;
    let videoBps = Math.max(120000, Math.floor((targetBytes * 8 * 0.92) / dur - audioBps));
    for (let attempt = 0; attempt < 3; attempt++) {
      await this.#ffmpeg(
        [
          '-i', inFile,
          '-vf', "scale='min(1280,iw)':-2,format=yuv420p",
          '-c:v', 'libx264', '-preset', 'veryfast',
          '-b:v', String(videoBps), '-maxrate', String(Math.floor(videoBps * 1.4)), '-bufsize', String(videoBps * 2),
          '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart',
          outFile,
        ],
        Math.max(this.timeoutMs, 120000),
      );
      const { size } = await fsp.stat(outFile);
      if (size <= targetBytes) return { size, videoBps };
      videoBps = Math.floor(videoBps * 0.7);
    }
    throw new UserError('Video tidak bisa dikompres sampai ukuran target. Coba potong durasinya dulu.');
  }

  async convert(inFile, outFile, fmt) {
    switch (fmt) {
      case 'mp3': return this.#ffmpeg(['-i', inFile, '-vn', '-c:a', 'libmp3lame', '-q:a', '3', outFile]);
      case 'ogg': return this.#ffmpeg(['-i', inFile, '-vn', '-c:a', 'libopus', '-b:a', '48k', outFile]);
      case 'wav': return this.#ffmpeg(['-i', inFile, '-vn', '-c:a', 'pcm_s16le', outFile]);
      case 'm4a': return this.#ffmpeg(['-i', inFile, '-vn', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', outFile]);
      case 'mp4':
        return this.#ffmpeg(['-i', inFile, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', outFile], 120000);
      case 'webm':
        return this.#ffmpeg(['-i', inFile, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-deadline', 'realtime', '-cpu-used', '6', '-c:a', 'libopus', outFile], 180000);
      case 'gif':
        return this.#ffmpeg(['-t', '8', '-i', inFile, '-vf', 'fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', outFile], 120000);
      default:
        throw new UserError(`Format "${fmt}" tidak didukung untuk audio/video.`);
    }
  }
}

export const AV_FORMATS = { audio: ['mp3', 'ogg', 'wav', 'm4a'], video: ['mp4', 'webm', 'gif'] };
