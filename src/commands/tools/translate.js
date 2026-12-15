import { resolveLanguage } from '../../services/ai/languages.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'translate',
  aliases: ['tr', 'terjemah'],
  category: 'TOOLS',
  description: 'Terjemahkan teks (memakai AI). Tanpa kode bahasa: Indonesia <-> Inggris',
  usage: '.translate [bahasa] <teks> (mis. .translate en selamat pagi)',
  cooldown: 4,
  async run(ctx) {
    const { app } = ctx;
    app.ai.assertAvailable();
    let target = null;
    let text = ctx.rawArgs.trim();

    const first = ctx.args[0];
    const lang = first ? resolveLanguage(first) : null;
    if (lang) {
      target = lang;
      text = ctx.rawArgs.trim().slice(first.length).trim();
    }
    if (!text) text = ctx.repliedText() || '';
    if (!text) throw new UserError(`Tulis teksnya, contoh: *${ctx.env.COMMAND_PREFIX}translate en selamat pagi*, atau balas sebuah pesan dengan *${ctx.env.COMMAND_PREFIX}translate en*.`);
    if (!target) target = ctx.user.lang === 'en' ? 'Indonesian' : 'English';

    ctx.reply(`🌐 *${target}*\n${await app.ai.translate(ctx.user, text, target)}`);
  },
};
