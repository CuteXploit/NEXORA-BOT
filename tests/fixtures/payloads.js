import { signBody } from '../../src/webhook/verifySignature.js';

let seq = 0;
export const newId = () => `wamid.FIX${Date.now()}${++seq}`;

function wrap(message, { name = 'Penguji', phoneNumberId = '1234567890' } = {}) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '15550001111', phone_number_id: phoneNumberId },
              contacts: [{ profile: { name }, wa_id: message.from }],
              messages: [message],
            },
          },
        ],
      },
    ],
  };
}

const base = (from, id) => ({ from, id: id ?? newId(), timestamp: String(Math.floor(Date.now() / 1000)) });

export const textPayload = (from, body, { id, replyTo } = {}) =>
  wrap({ ...base(from, id), type: 'text', text: { body }, ...(replyTo ? { context: { id: replyTo } } : {}) });

export const mediaPayload = (type, from, mediaId, { caption, mime, filename, id, voice, animated, replyTo } = {}) =>
  wrap({
    ...base(from, id),
    type,
    [type]: { id: mediaId, mime_type: mime, ...(caption ? { caption } : {}), ...(filename ? { filename } : {}), ...(voice ? { voice: true } : {}), ...(animated ? { animated: true } : {}) },
    ...(replyTo ? { context: { id: replyTo } } : {}),
  });

export const buttonReplyPayload = (from, replyId, title = 'Tombol') =>
  wrap({ ...base(from, undefined), type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: replyId, title } } });

export const statusPayload = (waId, status, errors) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: 'WABA_ID', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', statuses: [{ id: waId, status, recipient_id: '6282222222222', ...(errors ? { errors } : {}) }] } }] }],
});

/** Serialisasi + tanda tangan seperti yang dilakukan Meta. */
export function signed(payload, secret) {
  const raw = JSON.stringify(payload);
  return { raw, headers: { 'content-type': 'application/json', 'x-hub-signature-256': signBody(Buffer.from(raw), secret) } };
}
