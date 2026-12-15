import { PERSONAS } from '../../config/constants.js';
import { PERSONA_DESCRIPTIONS } from '../../services/ai/persona.js';
import { UserError } from '../../utils/errors.js';
import { parseOnOff } from '../../utils/menu.js';

export default {
  name: 'persona',
  aliases: ['kepribadian'],
  category: 'AI',
  description: 'Pilih kepribadian AI: asisten, guru, penulis, santai (atau gaya kustom)',
  usage: '.persona <nama> | .persona custom <gaya> | .persona custom off',
  cooldown: 3,
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;
    const arg = (ctx.args[0] || '').toLowerCase();

    if (!arg) {
      const custom = app.repos.ai.prefs.get(ctx.aiScopeId, 'custom_persona', '', ctx.aiChatKey);
      const persona = app.repos.ai.prefs.get(ctx.aiScopeId, 'persona', user.persona, ctx.aiChatKey);
      ctx.reply(
        `*Kepribadian AI*\nSaat ini: *${persona}*${custom ? `\nGaya kustom: ${custom}` : ''}\n\n` +
          PERSONAS.map((p) => `• *${prefix}persona ${p}* — ${PERSONA_DESCRIPTIONS[p]}`).join('\n') +
          `\n• *${prefix}persona custom <gaya>* — mis. "selalu jawab dengan pantun"`,
      );
      return;
    }

    if (arg === 'custom') {
      const text = ctx.args.slice(1).join(' ').trim();
      if (!text) throw new UserError(`Tulis gayanya, contoh: *${prefix}persona custom jawab singkat dan formal*. Matikan dengan *${prefix}persona custom off*.`);
      if (parseOnOff(text) === false) {
        app.repos.ai.prefs.delete(ctx.aiScopeId, 'custom_persona', ctx.aiChatKey);
        ctx.reply('Gaya kustom dihapus.');
        return;
      }
      if (text.length > 300) throw new UserError('Gaya kustom maksimal 300 karakter.');
      app.repos.ai.prefs.set(ctx.aiScopeId, 'custom_persona', text, ctx.aiChatKey);
      ctx.reply(`✅ Gaya kustom disimpan: "${text}"\n_(Gaya hanya memengaruhi cara bicara, tidak mengubah aturan bot.)_`);
      return;
    }

    if (!PERSONAS.includes(arg)) throw new UserError(`Persona "${arg}" tidak ada. Pilihan: ${PERSONAS.join(', ')}.`);
    if (ctx.msg.isGroup) app.repos.ai.prefs.set(ctx.aiScopeId, 'persona', arg, ctx.aiChatKey);
    else app.repos.users.update(user.id, { persona: arg });
    ctx.reply(`✅ Kepribadian AI diubah menjadi *${arg}* (${PERSONA_DESCRIPTIONS[arg]}).`);
  },
};
