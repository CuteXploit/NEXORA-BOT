import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import { imageInfo } from '../../services/multimedia/image.js';
import { withTempDir } from '../../utils/tempfiles.js';
import { formatBytes } from '../../utils/text.js';

export default {
  name: 'mediainfo',
  aliases: ['metadata'],
  category: 'MEDIA',
  description: 'Tampilkan metadata file (tipe asli, ukuran, dimensi, durasi, codec, hash)',
  usage: '.mediainfo (kirim/balas file)',
  cooldown: 4,
  async run(ctx) {
    const media = await ctx.getMedia({ kinds: ['image', 'video', 'audio', 'document'] });
    const lines = [
      '*Info file*',
      `• Tipe asli: ${media.mime} (${media.kind})`,
      `• Ukuran: ${formatBytes(media.size)}`,
      `• SHA-256: ${crypto.createHash('sha256').update(media.buffer).digest('hex').slice(0, 32)}…`,
    ];

    if (media.kind === 'image') {
      const i = await imageInfo(media.buffer);
      lines.push(`• Dimensi: ${i.width}×${i.height} px`, `• Format: ${i.format}${i.frames > 1 ? ` (animasi, ${i.frames} frame)` : ''}`, `• Transparansi: ${i.hasAlpha ? 'ya' : 'tidak'}`);
      if (i.density) lines.push(`• Kepadatan: ${i.density} dpi`);
    } else if (media.kind === 'video' || media.kind === 'audio') {
      await withTempDir(async (dir) => {
        const f = path.join(dir, `in.${media.ext}`);
        await fsp.writeFile(f, media.buffer);
        const p = await ctx.app.av.probe(f);
        const dur = parseFloat(p.format?.duration);
        if (Number.isFinite(dur)) lines.push(`• Durasi: ${dur.toFixed(1)} detik`);
        if (p.format?.bit_rate) lines.push(`• Bitrate total: ${Math.round(p.format.bit_rate / 1000)} kbps`);
        for (const s of p.streams ?? []) {
          if (s.codec_type === 'video') {
            const fps = s.avg_frame_rate && s.avg_frame_rate !== '0/0' ? eval_fraction(s.avg_frame_rate) : null;
            lines.push(`• Video: ${s.codec_name} ${s.width}×${s.height}${fps ? ` @ ${fps.toFixed(1)} fps` : ''}`);
          } else if (s.codec_type === 'audio') {
            lines.push(`• Audio: ${s.codec_name}, ${s.sample_rate} Hz, ${s.channels} kanal`);
          }
        }
      });
    } else if (media.ext === 'pdf') {
      try {
        const parser = new PDFParse({ data: new Uint8Array(media.buffer) });
        try {
          const d = await parser.getInfo();
          lines.push(`• Halaman: ${d.total}`);
          if (d.info?.Title) lines.push(`• Judul: ${String(d.info.Title).slice(0, 80)}`);
          if (d.info?.Author) lines.push(`• Penulis: ${String(d.info.Author).slice(0, 60)}`);
        } finally {
          await parser.destroy().catch(() => {});
        }
      } catch {
        lines.push('• PDF: metadata tidak terbaca (mungkin terenkripsi)');
      }
    }
    ctx.reply(lines.join('\n'));
  },
};

// "30000/1001" -> 29.97 tanpa eval
function eval_fraction(s) {
  const [a, b] = String(s).split('/').map(Number);
  return b ? a / b : a;
}
