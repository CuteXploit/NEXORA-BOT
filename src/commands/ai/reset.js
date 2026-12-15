export default {
  name: 'reset',
  aliases: ['lupakan'],
  category: 'AI',
  description: 'Hapus memori percakapan AI Anda',
  usage: '.reset',
  cooldown: 3,
  async run(ctx) {
    const n = ctx.app.repos.ai.memory.clear(ctx.aiScopeId, ctx.aiChatKey);
    ctx.reply(n ? `🧹 Memori percakapan AI dihapus (${n} entri).` : 'Memori percakapan AI Anda memang sudah kosong.');
  },
};
