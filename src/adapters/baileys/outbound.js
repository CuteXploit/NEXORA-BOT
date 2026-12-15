import fsp from 'node:fs/promises';
import path from 'node:path';

/**
 * Mengubah pesan keluar bot (lihat adapters/adapter.js) menjadi isi pesan Baileys.
 *
 * WhatsApp Web tidak punya "template" maupun tombol/daftar interaktif untuk akun
 * biasa, jadi tipe tersebut diturunkan menjadi teks biasa agar fitur lama tetap jalan.
 */
export async function toBaileysContent(msg) {
  switch (msg.type) {
    case 'text':
      return { text: msg.text };
    case 'buttons':
      return { text: `${msg.body}\n\n${msg.buttons.map((b) => `• ${b.title}`).join('\n')}` };
    case 'list': {
      const rows = msg.sections.flatMap((s) => s.rows.map((r) => `• ${r.title}${r.description ? ` — ${r.description}` : ''}`));
      return { text: `${msg.body}\n\n${rows.join('\n')}` };
    }
    case 'template':
      return { text: (msg.params || []).join('\n') || '-' };
    default:
      break;
  }

  const buffer = await fsp.readFile(msg.path);
  const mimetype = msg.mime || undefined;
  switch (msg.type) {
    case 'image':
      return { image: buffer, mimetype, caption: msg.caption || undefined };
    case 'video':
      return { video: buffer, mimetype, caption: msg.caption || undefined };
    case 'audio':
      // OGG/Opus dikirim sebagai pesan suara; format lain sebagai berkas audio biasa.
      return { audio: buffer, mimetype: mimetype || 'audio/mpeg', ptt: /ogg|opus/i.test(mimetype || '') };
    case 'document':
      return { document: buffer, mimetype: mimetype || 'application/octet-stream', fileName: msg.filename || path.basename(msg.path), caption: msg.caption || undefined };
    case 'sticker':
      return { sticker: buffer };
    default:
      throw new Error(`tipe pesan keluar tidak dikenal: ${msg.type}`);
  }
}
