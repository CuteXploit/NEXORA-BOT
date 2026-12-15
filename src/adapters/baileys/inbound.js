/**
 * Mengubah pesan mentah Baileys menjadi bentuk pesan masuk yang sama dengan hasil
 * parseWebhook() (src/webhook/parse.js), sehingga seluruh sistem pemrosesan pesan
 * yang sudah ada dipakai apa adanya.
 *
 * Modul ini murni (tanpa impor Baileys) agar mudah diuji.
 */

const WRAPPERS = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'editedMessage',
];

const MEDIA_KEYS = {
  imageMessage: 'image',
  videoMessage: 'video',
  audioMessage: 'audio',
  documentMessage: 'document',
  stickerMessage: 'sticker',
};

/** Membuka pembungkus (pesan sementara, sekali lihat, dsb.) sampai isi sebenarnya. */
export function unwrapContent(message) {
  let m = message;
  for (let i = 0; i < 6 && m; i++) {
    const key = WRAPPERS.find((k) => m[k]?.message);
    if (!key) break;
    m = m[key].message;
  }
  return m ?? null;
}

/** JID -> bagian pengguna tanpa angka perangkat: "628123:5@s.whatsapp.net" -> "628123". */
export function jidUser(jid) {
  if (!jid) return '';
  return String(jid).split('@')[0].split(':')[0];
}

export function jidServer(jid) {
  return String(jid ?? '').split('@')[1] ?? '';
}

export const isPnJid = (jid) => jidServer(jid) === 's.whatsapp.net';
export const isLidJid = (jid) => jidServer(jid) === 'lid';

/** Chat yang tidak diproses bot: status, siaran, dan saluran. Grup didukung. */
export function isIgnoredChat(jid) {
  if (!jid) return true;
  const s = jidServer(jid);
  return s === 'broadcast' || s === 'newsletter' || jid === 'status@broadcast';
}

function toMs(ts) {
  const n = Number(typeof ts?.toString === 'function' ? ts.toString() : ts);
  return n > 0 ? n * 1000 : Date.now();
}

const b64 = (v) => (v ? Buffer.from(v).toString('base64') : undefined);

/**
 * ID media = deskriptor unduhan (URL terenkripsi + kunci media) yang disandikan,
 * sehingga media yang diingat bot (mis. "media terakhir") tetap bisa diunduh
 * setelah bot di-restart. Tidak ada kredensial sesi di dalamnya.
 */
export function encodeMediaId(kind, x) {
  const d = {
    k: kind,
    u: x.url,
    p: x.directPath,
    m: b64(x.mediaKey),
    t: x.mimetype,
    l: Number(x.fileLength?.toString?.() ?? x.fileLength) || undefined,
  };
  return 'wa1.' + Buffer.from(JSON.stringify(d)).toString('base64url');
}

export function decodeMediaId(id) {
  if (typeof id !== 'string' || !id.startsWith('wa1.')) return null;
  try {
    const d = JSON.parse(Buffer.from(id.slice(4), 'base64url').toString('utf8'));
    if (!d?.k || !d.m || (!d.u && !d.p)) return null;
    return { kind: d.k, url: d.u, directPath: d.p, mediaKey: Buffer.from(d.m, 'base64'), mime: d.t, size: d.l };
  } catch {
    return null;
  }
}

/**
 * @param {object} m  pesan mentah Baileys (WAMessage)
 * @param {{number:string}} ctx  nomor pengirim (angka) yang sudah di-resolve
 * @returns {object|null} pesan ternormalisasi, atau null jika tidak berisi apa pun yang bisa diproses
 */
export function parseBaileysMessage(m, { number, chatId = m?.key?.remoteJid, isGroup = jidServer(chatId) === 'g.us', botMentioned = false }) {
  const content = unwrapContent(m?.message);
  const id = m?.key?.id;
  if (!content || !id || !number) return null;

  const base = {
    id: String(id),
    from: String(number), // nomor anggota/pengirim, bukan JID grup
    chatId: String(chatId || ''), // tujuan balasan; untuk grup berupa ...@g.us
    isGroup: Boolean(isGroup),
    botMentioned: Boolean(botMentioned),
    name: m.pushName || null,
    timestamp: toMs(m.messageTimestamp),
    replyTo: null,
    text: '',
    type: 'other',
  };

  const ctxInfo =
    content.extendedTextMessage?.contextInfo ??
    Object.values(content).find((v) => v && typeof v === 'object' && v.contextInfo)?.contextInfo;
  if (ctxInfo?.stanzaId) base.replyTo = String(ctxInfo.stanzaId);

  if (typeof content.conversation === 'string') return { ...base, type: 'text', text: content.conversation };
  if (content.extendedTextMessage) return { ...base, type: 'text', text: String(content.extendedTextMessage.text ?? '') };

  for (const [key, kind] of Object.entries(MEDIA_KEYS)) {
    const x = content[key];
    if (!x) continue;
    const caption = String(x.caption ?? '');
    return {
      ...base,
      type: kind,
      mediaId: encodeMediaId(kind, x),
      mime: x.mimetype,
      caption,
      text: caption,
      filename: x.fileName,
      animated: x.isAnimated === true,
      voice: kind === 'audio' && x.ptt === true,
    };
  }

  // Balasan tombol/daftar (kompatibel dengan konvensi id "cmd:..." di bot).
  const reply =
    content.buttonsResponseMessage?.selectedButtonId ??
    content.listResponseMessage?.singleSelectReply?.selectedRowId ??
    content.templateButtonReplyMessage?.selectedId;
  if (reply) {
    const id2 = String(reply);
    return { ...base, type: 'text', text: id2.startsWith('cmd:') ? id2.slice(4) : id2, interactive: true };
  }

  const rawType = Object.keys(content).find((k) => k !== 'messageContextInfo') ?? 'unknown';
  return { ...base, type: 'other', rawType };
}
