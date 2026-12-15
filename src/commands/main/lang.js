import { t } from '../../utils/i18n.js';

export default {
  name: 'lang',
  aliases: ['bahasa'],
  category: 'MAIN',
  description: 'Atur bahasa balasan bot (id atau en)',
  usage: '.lang id|en',
  cooldown: 3,
  async run(ctx) {
    const v = (ctx.args[0] || '').toLowerCase();
    if (!['id', 'en'].includes(v)) {
      ctx.reply(`Bahasa saat ini: *${ctx.user.lang}*. Pakai *${ctx.env.COMMAND_PREFIX}lang id* atau *${ctx.env.COMMAND_PREFIX}lang en*.`);
      return;
    }
    ctx.app.repos.users.update(ctx.user.id, { lang: v });
    ctx.reply(t(v, 'lang_set'));
  },
};
