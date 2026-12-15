/** Consistent WhatsApp-friendly message layout (plain text + WhatsApp markdown). */
export function chatCard(title, body, { icon = '✦', footer = 'NEXORA • WHATSAPP ASSISTANT' } = {}) {
  const cleanTitle = String(title || 'INFORMATION').toUpperCase();
  const content = String(body || '').trim();
  return [
    `╭━━〔 ${icon} *${cleanTitle}* 〕`,
    '┃',
    ...content.split('\n').map((line) => line ? `┃ ${line}` : '┃'),
    '┃',
    '╰━━━━━━━━━━━━━━━━━━',
    `_${footer}_`,
  ].join('\n');
}

export function chatNotice(title, body, icon = '💡') {
  return chatCard(title, body, { icon, footer: 'NEXORA • INFO' });
}
