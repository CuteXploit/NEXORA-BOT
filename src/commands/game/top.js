import { chatCard } from '../../utils/chatDesign.js';
import { chatKeyOf } from '../../services/games/engine.js';
import { maskNumber } from '../../utils/phone.js';

const MEDAL = ['🥇', '🥈', '🥉'];

export default {
  name: 'top',
  aliases: ['skor', 'leaderboard'],
  category: 'GAME',
  description: 'Papan skor game di grup ini, atau skor pribadimu di chat pribadi',
  usage: '.top',
  cooldown: 3,
  feature: 'game',
  async run(ctx) {
    const { repos } = ctx.app;
    if (ctx.msg.isGroup) {
      const rows = repos.games.top(chatKeyOf(ctx), 10);
      if (!rows.length) {
        ctx.reply(chatCard('Papan Skor', `Belum ada skor di grup ini. Mulai main dengan *${ctx.env.COMMAND_PREFIX}game*!`, { icon: '🏆' }));
        return;
      }
      const lines = rows.map((r, i) => `${MEDAL[i] ?? `${i + 1}.`} *${r.name || maskNumber(r.number)}* — ${r.points} poin (${r.wins} menang)`);
      ctx.reply(chatCard('Papan Skor Grup', lines.join('\n'), { icon: '🏆' }));
      return;
    }
    // Chat pribadi: hanya tampilkan data milik sendiri; identitas pemain lain tidak pernah dibuka.
    const me = repos.games.total(ctx.user.id);
    ctx.reply(
      chatCard(
        'Skor Pribadimu',
        me.points
          ? `⭐ Total poin : *${me.points}*\n🏅 Kemenangan : *${me.wins}*\n📊 Peringkat : *#${me.rank}* dari ${me.players} pemain\n\n_Skor grup dilihat dengan *${ctx.env.COMMAND_PREFIX}top* di dalam grup._`
          : `Kamu belum punya poin. Mulai main dengan *${ctx.env.COMMAND_PREFIX}game*!`,
        { icon: '🏆' },
      ),
    );
  },
};
