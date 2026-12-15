import fs from 'node:fs';
import path from 'node:path';
import { chatCard } from '../../utils/chatDesign.js';

let version = '1.0.0';
try { version = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')).version; } catch { /* default */ }

export default {
  name: 'info', category: 'MAIN', description: 'Informasi tentang bot', usage: '.info', cooldown: 3, public: true,
  async run(ctx) {
    const { app } = ctx;
    const count = app.registry.grouped({ isAdmin: false, repos: app.repos }).reduce((n, g) => n + g.commands.length, 0);
    ctx.reply(chatCard('Tentang Bot', [
      `🤖 *${app.env.BOT_NAME}*  ·  v${version}`,
      `_${app.env.BOT_PURPOSE}_`, '',
      '╭─〔 SYSTEM OVERVIEW 〕',
      `┃ ⚡ Fitur tersedia : ${count}`,
      `┃ ⌨️ Prefix        : ${app.env.COMMAND_PREFIX}`,
      `┃ 🌏 Zona waktu    : ${app.env.BOT_TZ}`,
      `┃ 🔌 Platform      : ${app.adapter.name}`,
      '╰━━━━━━━━━━━━━━━━━━', '',
      `🛡️ Data dapat diekspor dengan *${app.env.COMMAND_PREFIX}mydata* dan dihapus dengan *${app.env.COMMAND_PREFIX}deletemydata*.`
    ].join('\n'), { icon: 'ℹ️' }));
  },
};
