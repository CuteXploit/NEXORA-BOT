const ICONS = {
  MAIN: '🏠', AI: '🤖', GAME: '🎮', STIKER: '🎨', MEDIA: '🎬',
  TOOLS: '🧰', PRIVASI: '🛡️', ADMIN: '👑',
};

const TITLES = {
  MAIN: 'MENU UTAMA', AI: 'AI & ASISTEN', GAME: 'GAME CENTER',
  STIKER: 'STICKER STUDIO', MEDIA: 'MEDIA TOOLS', TOOLS: 'TOOLS & UTILITIES',
  PRIVASI: 'PRIVACY CENTER', ADMIN: 'ADMIN CONTROL',
};

export const categoryIcon = (category) => ICONS[category] || '✨';

export function commandLine(cmd, prefix) {
  const usage = cmd.usage || `${prefix}${cmd.name}`;
  return `┃  ▸ *${usage}*\n┃    _${cmd.description}_`;
}

export function formatCategory(group, prefix) {
  const title = TITLES[group.category] || group.category.replaceAll('_', ' ');
  const lines = group.commands.map((cmd) => {
    const line = commandLine(cmd, prefix);
    const enabled = !cmd._disabled;
    return enabled ? line : `${line}\n┃    ⚪ _dinonaktifkan admin_`;
  });
  return [
    `╭━━〔 ${categoryIcon(group.category)} *${title}* 〕`,
    `┃  _${group.commands.length} fitur tersedia_`,
    '┣━━━━━━━━━━━━━━━━━━',
    ...lines,
    '╰━━━━━━━━━━━━━━━━━━',
  ].join('\n');
}

export function formatMenuHeader(botName, prefix, total, categoryCount) {
  return [
    '╭━━━━━━━━━━━━━━━━━━━━━━╮',
    `┃      ✦ *${botName}* ✦`,
    '┃  _YOUR PERSONAL WHATSAPP ASSISTANT_',
    '╰━━━━━━━━━━━━━━━━━━━━━━╯',
    '',
    '👋 *Halo! Selamat datang.*',
    `Ada *${total} fitur* dalam *${categoryCount} kategori* yang siap digunakan.`,
    '',
    '╭─〔 ⚡ *QUICK START* 〕',
    `┃  • *${prefix}ai* _pertanyaan_`,
    `┃  • *${prefix}game* untuk bermain`,
    `┃  • *${prefix}help* untuk bantuan`,
    '╰━━━━━━━━━━━━━━━━━━',
  ].join('\n');
}

export function formatMenuFooter(prefix) {
  return [
    '╭─〔 💡 *PANDUAN SINGKAT* 〕',
    `┃  *${prefix}help* _nama fitur_  — detail fitur`,
    `┃  *${prefix}menu* _kategori_   — buka kategori`,
    `┃  *${prefix}menu all*         — semua fitur`,
    '╰━━━━━━━━━━━━━━━━━━',
    '_Made with care • NEXORA BOT_',
  ].join('\n');
}

export function parseOnOff(arg) {
  const a = String(arg ?? '').toLowerCase();
  if (['on', 'aktif', 'nyala', '1', 'ya'].includes(a)) return true;
  if (['off', 'mati', 'nonaktif', '0', 'tidak'].includes(a)) return false;
  return null;
}
