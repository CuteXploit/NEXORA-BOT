/**
 * Mengubah payload webhook Meta menjadi pesan masuk yang sudah dinormalisasi.
 *
 * Pesan: { id, from, name, timestamp, type, text, mediaId, mime, caption, filename, animated, voice, replyTo }
 *   type: text | image | video | audio | document | sticker | other
 * Status: { id, status, recipient, errors:[{code,title,message}] }
 */
export function parseWebhook(payload) {
  const messages = [];
  const statuses = [];
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.entry)) return { messages, statuses };

  for (const entry of payload.entry) {
    for (const change of entry?.changes ?? []) {
      if (change?.field !== 'messages') continue;
      const v = change.value ?? {};
      const names = new Map((v.contacts ?? []).map((c) => [String(c.wa_id), c.profile?.name]));

      for (const m of v.messages ?? []) {
        if (!m?.id || !m?.from) continue;
        const base = {
          id: String(m.id),
          from: String(m.from),
          name: names.get(String(m.from)) ?? null,
          timestamp: Number(m.timestamp) ? Number(m.timestamp) * 1000 : Date.now(),
          replyTo: m.context?.id ?? null,
          text: '',
          type: 'other',
        };
        switch (m.type) {
          case 'text':
            messages.push({ ...base, type: 'text', text: String(m.text?.body ?? '') });
            break;
          case 'image':
          case 'video':
          case 'document':
          case 'audio':
          case 'sticker': {
            const x = m[m.type] ?? {};
            messages.push({
              ...base,
              type: m.type,
              mediaId: x.id,
              mime: x.mime_type,
              caption: x.caption ?? '',
              text: String(x.caption ?? ''),
              filename: x.filename,
              animated: x.animated === true,
              voice: x.voice === true,
            });
            break;
          }
          case 'interactive': {
            const r = m.interactive?.button_reply ?? m.interactive?.list_reply;
            const id = String(r?.id ?? '');
            messages.push({ ...base, type: 'text', text: id.startsWith('cmd:') ? id.slice(4) : String(r?.title ?? id), interactive: true });
            break;
          }
          case 'button':
            messages.push({ ...base, type: 'text', text: String(m.button?.payload ?? m.button?.text ?? '') });
            break;
          default:
            messages.push({ ...base, type: 'other', rawType: m.type });
        }
      }

      for (const s of v.statuses ?? []) {
        if (!s?.id) continue;
        statuses.push({
          id: String(s.id),
          status: s.status,
          recipient: s.recipient_id,
          errors: (s.errors ?? []).map((e) => ({ code: e.code, title: e.title, message: e.message ?? e.error_data?.details })),
        });
      }
    }
  }
  return { messages, statuses };
}
