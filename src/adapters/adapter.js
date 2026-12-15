import { WA_LIMITS } from '../config/constants.js';
import { truncate } from '../utils/text.js';

/**
 * Antarmuka adapter WhatsApp. Semua command hanya bicara ke antarmuka ini,
 * tidak pernah langsung ke Meta, sehingga bisa diganti ConsoleAdapter saat uji.
 *
 * Bentuk pesan keluar (outbound):
 *   { type:'text', text }
 *   { type:'buttons', body, buttons:[{id,title}] }                  (maks 3 tombol)
 *   { type:'list', body, button, sections:[{title, rows:[{id,title,description?}]}] }
 *   { type:'image'|'video'|'audio'|'document'|'sticker', path, mime, caption?, filename? }
 *   { type:'template', name, lang, params:[string] }
 */
export class WhatsAppAdapter {
  /** @returns {string} */
  get name() {
    throw new Error('belum diimplementasikan');
  }
  /** Apakah tombol/daftar interaktif didukung. */
  get supportsInteractive() {
    return false;
  }
  /** Apakah aturan jendela layanan 24 jam (template di luar jendela) berlaku. Hanya Cloud API. */
  get enforcesServiceWindow() {
    return true;
  }
  /** false = adapter belum bisa mengirim (mis. WhatsApp Web belum terhubung); antrean keluar menahan pesan. */
  get ready() {
    return true;
  }
  /** @returns {Promise<{id:string}>} */
  async send(_to, _message) {
    throw new Error('belum diimplementasikan');
  }
  /** Tandai pesan masuk terbaca + tampilkan indikator mengetik. */
  async markReadAndType(_messageId) {
    throw new Error('belum diimplementasikan');
  }
  /** @returns {Promise<{buffer:Buffer, mime:string}>} */
  async downloadMedia(_mediaId, _opts) {
    throw new Error('belum diimplementasikan');
  }
  async health() {
    return { ok: true };
  }
}

export const ADAPTER_METHODS = ['send', 'markReadAndType', 'downloadMedia', 'health'];

export function assertAdapter(a) {
  for (const m of ADAPTER_METHODS) {
    if (typeof a?.[m] !== 'function') throw new Error(`Adapter tidak valid: method ${m}() tidak ada`);
  }
  if (typeof a.name !== 'string') throw new Error('Adapter tidak valid: properti name tidak ada');
  return a;
}

const MEDIA_TYPES = ['image', 'video', 'audio', 'document', 'sticker'];
export const isMediaType = (t) => MEDIA_TYPES.includes(t);

/** Merapikan pesan keluar agar sesuai batas WhatsApp (judul tombol, jumlah baris, dsb). */
export function normalizeOutbound(msg) {
  const m = { ...msg };
  switch (m.type) {
    case 'text':
      m.text = truncate(m.text ?? '', WA_LIMITS.textBody);
      if (!m.text.trim()) throw new Error('pesan teks kosong');
      break;
    case 'buttons':
      m.body = truncate(m.body ?? '', WA_LIMITS.interactiveBody);
      m.buttons = (m.buttons || []).slice(0, WA_LIMITS.buttons).map((b) => ({ id: String(b.id).slice(0, 256), title: truncate(b.title, WA_LIMITS.buttonTitle, '') }));
      if (!m.buttons.length) throw new Error('tombol kosong');
      break;
    case 'list':
      m.body = truncate(m.body ?? '', WA_LIMITS.interactiveBody);
      m.button = truncate(m.button || 'Pilih', WA_LIMITS.listButton, '');
      m.sections = (m.sections || []).map((s) => ({
        title: truncate(s.title || ' ', WA_LIMITS.sectionTitle, ''),
        rows: (s.rows || []).map((r) => ({
          id: String(r.id).slice(0, 200),
          title: truncate(r.title, WA_LIMITS.listRowTitle, ''),
          ...(r.description ? { description: truncate(r.description, WA_LIMITS.listRowDesc) } : {}),
        })),
      }));
      if (m.sections.reduce((n, s) => n + s.rows.length, 0) > WA_LIMITS.listRows) throw new Error('daftar melebihi 10 baris');
      break;
    case 'template':
      m.params = (m.params || []).map((p) =>
        String(p).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 1000) || '-',
      );
      break;
    default:
      if (isMediaType(m.type)) {
        if (!m.path) throw new Error(`pesan ${m.type} butuh path file`);
        if (m.caption) m.caption = truncate(m.caption, WA_LIMITS.caption);
      } else {
        throw new Error(`tipe pesan keluar tidak dikenal: ${m.type}`);
      }
  }
  return m;
}

export function describeOutbound(m) {
  switch (m.type) {
    case 'text': return m.text;
    case 'buttons': return `${m.body} [${m.buttons.map((b) => b.title).join(' | ')}]`;
    case 'list': return `${m.body} [daftar: ${m.sections.flatMap((s) => s.rows.map((r) => r.title)).join(', ')}]`;
    case 'template': return `[template ${m.name}] ${m.params.join(' / ')}`;
    default: return `[${m.type}]${m.caption ? ' ' + m.caption : ''}`;
  }
}
