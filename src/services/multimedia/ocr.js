import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { UserError } from '../../utils/errors.js';

/**
 * OCR dengan tesseract.js. Worker dibuat sekali (lazy) dan dipakai ulang; data bahasa
 * diunduh sekali ke data/tessdata (butuh internet saat pemakaian pertama),
 * atau dibaca dari OCR_LANG_PATH jika sudah ada secara lokal.
 */
export class OcrService {
  constructor({ env, jobs, logger, dataDir }) {
    this.env = env;
    this.jobs = jobs;
    this.logger = logger;
    this.cachePath = path.join(dataDir, 'tessdata');
    this.worker = null;
    this.starting = null;
  }

  async #ensure() {
    if (this.worker) return this.worker;
    if (!this.starting) {
      fs.mkdirSync(this.cachePath, { recursive: true });
      const opts = { cachePath: this.cachePath, logger: () => {} };
      if (this.env.OCR_LANG_PATH) {
        opts.langPath = this.env.OCR_LANG_PATH;
        opts.gzip = false;
      }
      const startTimeout = new Promise((_, rej) => setTimeout(() => rej(new Error('waktu habis mengunduh data bahasa')), 45000).unref());
      const creating = createWorker(this.env.OCR_LANGS, 1, opts);
      creating.catch(() => {});
      this.starting = Promise.race([creating, startTimeout])
        .then((w) => (this.worker = w))
        .catch((err) => {
          this.starting = null;
          throw err;
        });
    }
    return this.starting;
  }

  async recognize(buffer) {
    return this.jobs.run(async () => {
      // praproses: skala abu-abu, normalisasi kontras, perbesar gambar kecil
      const meta = await sharp(buffer).metadata();
      let img = sharp(buffer).rotate().grayscale().normalize();
      if ((meta.width || 0) < 1000) img = img.resize({ width: 1400 });
      const prepared = await img.png().toBuffer();
      let worker;
      try {
        worker = await this.#ensure();
      } catch (err) {
        this.logger.error({ err: err.message }, 'OCR gagal dimulai');
        throw new UserError('📝 OCR belum siap (data bahasa belum terunduh; server butuh internet pada pemakaian pertama).');
      }
      const timer = new Promise((_, rej) => setTimeout(() => rej(new UserError('📝 OCR terlalu lama dan dihentikan.')), this.env.JOB_TIMEOUT_MS));
      const { data } = await Promise.race([worker.recognize(prepared), timer]);
      return { text: (data.text || '').trim(), confidence: Math.round(data.confidence || 0) };
    });
  }

  async terminate() {
    if (this.worker) await this.worker.terminate().catch(() => {});
    this.worker = null;
    this.starting = null;
  }
}
