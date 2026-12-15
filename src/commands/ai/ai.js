import { UserError } from '../../utils/errors.js';
import { parseOnOff } from '../../utils/menu.js';

export default {
  name: 'ai',
  aliases: ['tanya'],
  category: 'AI',
  description: 'Ngobrol dengan AI (punya memori percakapan). Kirim foto + caption untuk bertanya soal gambar.',
  usage: '.ai <pertanyaan> | .ai on | .ai off',
  cooldown: 3,
  async run(ctx) {
    const { app, user } = ctx;
    const prefix = ctx.env.COMMAND_PREFIX;

    if (!ctx.auto) {
      const sub = parseOnOff(ctx.args[0]);
      if (ctx.args.length === 1 && sub !== null) {
        app.ai.assertAvailable();
        if (sub && !ctx.msg.isGroup && !app.ai.privateAutoReply) {
          ctx.reply(`🤖 Auto-reply di chat pribadi sedang dinonaktifkan admin. Anda tetap bisa bertanya dengan *${prefix}ai <pertanyaan>*.`);
          return;
        }
        app.repos.ai.prefs.set(ctx.aiScopeId, 'enabled', sub ? '1' : '0', ctx.aiChatKey);
        ctx.reply(
          sub
            ? `🤖 Mode AI *aktif* di chat ini. Pesan biasa Anda akan dijawab AI. Kirim *${prefix}ai off* untuk menghentikan, *${prefix}reset* untuk menghapus memori.`
            : '🤖 Mode AI *dimatikan* di chat ini. Anda masih bisa bertanya dengan *' + prefix + 'ai <pertanyaan>*.',
        );
        return;
      }
    }

    app.ai.assertAvailable();

    // gambar: dari pesan ini atau dari pesan yang dibalas (tanpa fallback ke media lama)
    let image = null;
    if (!ctx.auto && (ctx.msg.type === 'image' || ctx.msg.replyTo)) {
      try {
        const m = await ctx.getMedia({ kinds: ['image'], allowRecent: false });
        image = m.buffer;
      } catch (err) {
        if (ctx.msg.type === 'image') throw err; // gambar yang dikirim sendiri harus valid
      }
    }
    if (image && !app.ai.visionEnabled) {
      throw new UserError('🖼️ Analisis gambar belum diaktifkan admin (butuh AI_VISION=true dan model yang mendukung gambar).');
    }
    const question = ctx.rawArgs.trim() || (image ? 'Jelaskan isi gambar ini.' : '');
    const answer = await app.ai.chat(user, question, { image, chatKey: ctx.aiChatKey, scopeId: ctx.aiScopeId });
    ctx.reply(answer);
  },
};
