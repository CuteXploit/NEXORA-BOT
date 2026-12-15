import { spawn } from 'node:child_process';
import { UserError } from './errors.js';

/**
 * Menjalankan program eksternal TANPA shell. Argumen selalu berupa array,
 * sehingga input pengguna tidak pernah diinterpretasi sebagai perintah.
 *
 * @param {string} cmd   nama program ("ffmpeg", "ffprobe", ...)
 * @param {string[]} args
 * @param {{timeoutMs?:number, input?:Buffer|string, maxOutput?:number, binary?:boolean}} opts
 */
export function run(cmd, args, { timeoutMs = 60000, input, maxOutput = 8 * 1024 * 1024, binary = false } = {}) {
  if (!Array.isArray(args)) throw new TypeError('args harus array');
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    let outSize = 0;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      outSize += d.length;
      if (outSize <= maxOutput) out.push(d);
    });
    child.stderr.on('data', (d) => {
      if (Buffer.concat(err).length < 64 * 1024) err.push(d);
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      if (e.code === 'ENOENT') reject(new Error(`Program "${cmd}" tidak ditemukan. Pasang dulu (lihat README bagian instalasi).`));
      else reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(out);
      const stderr = Buffer.concat(err).toString('utf8');
      if (timedOut) return reject(new UserError('Pemrosesan terlalu lama dan dihentikan. Coba file yang lebih kecil.', { code: 'timeout' }));
      if (code !== 0) {
        const e = new Error(`${cmd} gagal (kode ${code}): ${stderr.split('\n').slice(-6).join('\n').trim()}`);
        e.code = 'exec_failed';
        e.stderr = stderr;
        return reject(e);
      }
      resolve({ stdout: binary ? stdout : stdout.toString('utf8'), stderr });
    });
    child.stdin.on('error', () => {});
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
}
