import { truncate } from '../../utils/text.js';

export default {
  name: 'memory',
  aliases: ['memori'],
  category: 'AI',
  description: 'Lihat apa yang diingat AI dari percakapan Anda',
  usage: '.memory',
  cooldown: 3,
  async run(ctx) {
    const { app, user } = ctx;
    const count = app.repos.ai.memory.count(ctx.aiScopeId, ctx.aiChatKey);
    if (!count) {
      ctx.reply('AI belum menyimpan apa pun dari percakapan Anda.');
      return;
    }
    const recent = app.repos.ai.memory.list(ctx.aiScopeId, 6, ctx.aiChatKey);
    const lines = recent.map((m) => `${m.role === 'user' ? '🧑' : '🤖'} ${truncate(m.content.replace(/\s+/g, ' '), 120)}`);
    ctx.reply(
      `*Memori AI* — ${count} entri, disimpan maksimal ${ctx.env.AI_MEMORY_TTL_HOURS} jam dan dibatasi ±${ctx.env.AI_MEMORY_MAX_TOKENS} token.\n\nTerakhir:\n${lines.join('\n')}\n\nHapus dengan *${ctx.env.COMMAND_PREFIX}reset*.`,
    );
  },
};
