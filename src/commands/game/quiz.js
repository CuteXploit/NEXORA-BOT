import { chatCard } from '../../utils/chatDesign.js';
import { gameSessions, quizQuestions } from './game.js';

export default {
  name: 'quiz',
  aliases: ['kuis'],
  category: 'GAME',
  description: 'Mulai kuis pengetahuan umum di chat atau grup',
  usage: '.quiz',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const key = ctx.msg.chatId || ctx.user.number;
    const questions = quizQuestions();
    const question = questions[Math.floor(Math.random() * questions.length)];
    gameSessions().set(key, { type: 'quiz', answer: question.a, startedAt: Date.now() });
    ctx.reply(chatCard('Quiz Challenge', `❓ *${question.q}*\n\nKirim jawaban dengan:\n*${ctx.env.COMMAND_PREFIX}jawab <jawaban>*\n\n🏁 Siapa cepat, dia dapat!`, { icon: '🧠' }));
  },
};
