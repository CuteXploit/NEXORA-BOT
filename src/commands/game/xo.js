import { chatCard } from '../../utils/chatDesign.js';
import { chatKeyOf, getSession, endSession, tryStart, rnd, award, displayName, touch, POINTS } from '../../services/games/engine.js';
import { newBoard, winner, isFull, botMove, render } from '../../services/games/xo.js';

export default {
  name: 'xo',
  aliases: ['tictactoe', 'ttt'],
  category: 'GAME',
  description: 'Tic-tac-toe melawan bot: kamu ❌, bot ⭕',
  usage: '.xo | .xo <1-9>',
  cooldown: 1,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    const key = chatKeyOf(ctx);
    const arg = ctx.args[0];

    if (!arg) {
      const cur = getSession(key);
      if (cur?.kind === 'xo') {
        ctx.reply(chatCard('Tic-Tac-Toe', `${render(cur.board)}\n\nGiliran *${cur.playerName}* (❌). Pilih: *${p}xo <1-9>*`, { icon: '⭕' }));
        return;
      }
      const board = newBoard();
      const ok = tryStart(ctx, { kind: 'xo', game: 'xo', title: 'Tic-Tac-Toe', board, playerId: ctx.user.id, playerName: displayName(ctx), again: `${p}xo`, howTo: `*${p}xo <1-9>*` });
      if (!ok) return;
      ctx.reply(chatCard('Tic-Tac-Toe', `${render(board)}\n\n*${displayName(ctx)}* = ❌ (jalan duluan), Bot = ⭕\nPilih kotak: *${p}xo <1-9>*\n🏳️ *${p}nyerah*\n⭐ Menang ${POINTS.xo.menang} poin, seri ${POINTS.xo.seri} poin`, { icon: '⭕' }));
      return;
    }

    const s = getSession(key);
    if (!s || s.kind !== 'xo') {
      ctx.reply(chatCard('Belum Ada Game', `Mulai dengan *${p}xo*.`, { icon: '💡' }));
      return;
    }
    if (s.playerId !== ctx.user.id) {
      ctx.reply(chatCard('Bukan Giliranmu', `Game ini dimainkan oleh *${s.playerName}*. Mulai game sendiri setelah selesai dengan *${p}xo*.`, { icon: '⏳' }));
      return;
    }
    const n = Number(arg);
    if (!Number.isInteger(n) || n < 1 || n > 9) {
      ctx.reply(chatCard('Input Tidak Valid', 'Pilih nomor kotak 1 sampai 9.', { icon: '⚠️' }));
      return;
    }
    if (s.board[n - 1]) {
      ctx.reply(chatCard('Kotak Terisi', `Kotak ${n} sudah terisi.\n\n${render(s.board)}`, { icon: '⚠️' }));
      return;
    }
    touch(s);
    s.board[n - 1] = 'X';
    if (winner(s.board) === 'X') {
      endSession(key);
      ctx.reply(chatCard('Kamu Menang!', `${render(s.board)}\n\n🎉 ${award(ctx, POINTS.xo.menang)}\n\nMain lagi: *${s.again}*`, { icon: '🏆' }));
      return;
    }
    if (isFull(s.board)) {
      endSession(key);
      ctx.reply(chatCard('Seri!', `${render(s.board)}\n\n🤝 ${award(ctx, POINTS.xo.seri)}\n\nMain lagi: *${s.again}*`, { icon: '🤝' }));
      return;
    }
    s.board[botMove(s.board, 'O', 'X', rnd)] = 'O';
    if (winner(s.board) === 'O') {
      endSession(key);
      ctx.reply(chatCard('Bot Menang', `${render(s.board)}\n\n🤖 Bot menang kali ini. Balas dendam: *${s.again}*`, { icon: '🤖' }));
      return;
    }
    if (isFull(s.board)) {
      endSession(key);
      ctx.reply(chatCard('Seri!', `${render(s.board)}\n\n🤝 ${award(ctx, POINTS.xo.seri)}\n\nMain lagi: *${s.again}*`, { icon: '🤝' }));
      return;
    }
    ctx.reply(chatCard('Tic-Tac-Toe', `${render(s.board)}\n\nGiliranmu lagi: *${p}xo <1-9>*`, { icon: '⭕' }));
  },
};
