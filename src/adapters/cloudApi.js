import fsp from 'node:fs/promises';
import path from 'node:path';
import { WhatsAppAdapter, normalizeOutbound, isMediaType } from './adapter.js';
import { HttpError, UserError, isRetryableStatus } from '../utils/errors.js';

// Kode error Meta yang layak dicoba ulang (batas kecepatan, gangguan sementara).
const RETRYABLE_CODES = new Set([4, 17, 80007, 130429, 131048, 131056, 133016, 1, 2]);
// Kode error yang tidak ada gunanya diulang.
const FATAL_CODES = new Set([190, 100, 131047, 131026, 131030, 131008, 131009, 132000, 132001, 132012, 132015, 132016, 132018]);

/**
 * Adapter produksi: WhatsApp Business Cloud API resmi dari Meta.
 * Status: belum teruji terhadap akun Meta asli (tidak ada akses dari lingkungan pengembangan).
 */
export class CloudApiAdapter extends WhatsAppAdapter {
  constructor({ env, logger, fetchImpl = globalThis.fetch }) {
    super();
    this.env = env;
    this.logger = logger;
    this.fetch = fetchImpl;
    this.base = `https://graph.facebook.com/${env.GRAPH_API_VERSION}`;
    this.pnid = env.WA_PHONE_NUMBER_ID;
  }

  get name() {
    return 'cloud';
  }
  get supportsInteractive() {
    return true;
  }

  async #request(method, url, { json, form, timeoutMs = 30000, raw = false, auth = true } = {}) {
    const headers = {};
    if (auth) headers.Authorization = `Bearer ${this.env.WA_ACCESS_TOKEN}`;
    let body;
    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    } else if (form) {
      body = form;
    }
    let res;
    try {
      res = await this.fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      throw new HttpError(`Jaringan ke Meta gagal: ${err.message}`, { retryable: true });
    }
    if (raw && res.ok) return res;
    let data = null;
    const text = await res.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text.slice(0, 300) };
    }
    if (!res.ok) {
      const e = data?.error || {};
      const code = e.code ?? null;
      const detail = e.error_data?.details || e.error_user_msg || '';
      const retryAfter = Number(res.headers.get('retry-after')) * 1000 || 0;
      const retryable = FATAL_CODES.has(code) ? false : RETRYABLE_CODES.has(code) || isRetryableStatus(res.status);
      throw new HttpError(`Meta API ${res.status} kode ${code ?? '-'}: ${e.message || 'error'}${detail ? ` (${detail})` : ''}`, {
        status: res.status,
        code,
        retryable,
        retryAfterMs: retryAfter,
        body: data,
      });
    }
    return data;
  }

  async #uploadMedia(msg) {
    const buf = await fsp.readFile(msg.path);
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', msg.mime);
    form.append('file', new Blob([buf], { type: msg.mime }), msg.filename || path.basename(msg.path));
    const data = await this.#request('POST', `${this.base}/${this.pnid}/media`, { form, timeoutMs: 60000 });
    if (!data?.id) throw new HttpError('Unggah media tidak mengembalikan id', { retryable: true });
    return data.id;
  }

  #buildBody(to, m, mediaId) {
    const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
    switch (m.type) {
      case 'text':
        return { ...base, type: 'text', text: { body: m.text, preview_url: false } };
      case 'buttons':
        return {
          ...base,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: m.body },
            action: { buttons: m.buttons.map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title } })) },
          },
        };
      case 'list':
        return {
          ...base,
          type: 'interactive',
          interactive: { type: 'list', body: { text: m.body }, action: { button: m.button, sections: m.sections } },
        };
      case 'template':
        return {
          ...base,
          type: 'template',
          template: {
            name: m.name,
            language: { code: m.lang },
            components: m.params?.length ? [{ type: 'body', parameters: m.params.map((text) => ({ type: 'text', text })) }] : [],
          },
        };
      default: {
        const media = { id: mediaId };
        if (m.caption && ['image', 'video', 'document'].includes(m.type)) media.caption = m.caption;
        if (m.type === 'document') media.filename = m.filename || path.basename(m.path);
        return { ...base, type: m.type, [m.type]: media };
      }
    }
  }

  async send(to, message) {
    const m = normalizeOutbound(message);
    let mediaId;
    if (isMediaType(m.type)) mediaId = await this.#uploadMedia(m);
    const data = await this.#request('POST', `${this.base}/${this.pnid}/messages`, { json: this.#buildBody(to, m, mediaId) });
    return { id: data?.messages?.[0]?.id ?? null };
  }

  async markReadAndType(messageId) {
    await this.#request('POST', `${this.base}/${this.pnid}/messages`, {
      json: { messaging_product: 'whatsapp', status: 'read', message_id: messageId, typing_indicator: { type: 'text' } },
      timeoutMs: 10000,
    });
  }

  async downloadMedia(mediaId, { maxBytes = 25 * 1024 * 1024 } = {}) {
    const meta = await this.#request('GET', `${this.base}/${encodeURIComponent(mediaId)}`, { timeoutMs: 15000 });
    if (!meta?.url) throw new UserError('Media tidak ditemukan atau sudah kedaluwarsa. Kirim ulang filenya.');
    if (meta.file_size && meta.file_size > maxBytes) {
      throw new UserError(`File terlalu besar (${(meta.file_size / 1048576).toFixed(1)} MB). Batas bot ${(maxBytes / 1048576).toFixed(0)} MB.`);
    }
    const res = await this.#request('GET', meta.url, { raw: true, timeoutMs: 60000 });
    const len = Number(res.headers.get('content-length'));
    if (len && len > maxBytes) throw new UserError('File terlalu besar untuk diproses bot.');
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > maxBytes) throw new UserError('File terlalu besar untuk diproses bot.');
    return { buffer, mime: meta.mime_type || res.headers.get('content-type') || 'application/octet-stream' };
  }

  async health() {
    try {
      const d = await this.#request('GET', `${this.base}/${this.pnid}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier`, { timeoutMs: 8000 });
      return { ok: true, number: d.display_phone_number, name: d.verified_name, quality: d.quality_rating, tier: d.messaging_limit_tier };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
}
