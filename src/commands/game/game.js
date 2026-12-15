import { chatCard } from '../../utils/chatDesign.js';
const sessions = new Map();
const QUIZ = [
  { q: 'Apa ibu kota Indonesia?', a: ['jakarta'] },
  { q: 'Planet apa yang dikenal sebagai Planet Merah?', a: ['mars'] },
  { q: 'Berapa hasil 9 × 7?', a: ['63'] },
  { q: 'Apa nama proses tumbuhan membuat makanan dengan bantuan cahaya?', a: ['fotosintesis'] },
  { q: 'Hewan darat tercepat di dunia adalah?', a: ['cheetah', 'citah'] },
  { q: 'Apa satuan dasar arus listrik?', a: ['ampere', 'amp'] },
];

export default {
  name: 'game',
  aliases: ['games'],
  category: 'GAME',
  description: 'Lihat daftar game dan cara bermain di chat atau grup',
  usage: '.game',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const prefix = ctx.env.COMMAND_PREFIX;
    ctx.reply(chatCard('Game Center', [
      'Pilih permainan yang ingin kamu mulai!', '',
      '🧠 *1. KUIS CEPAT*',
      `┃ Mulai : *${prefix}quiz*`,
      `┃ Jawab : *${prefix}jawab <jawaban>*`, '',
      '🔢 *2. TEBAK ANGKA*',
      `┃ Mulai : *${prefix}tebakangka*`,
      `┃ Tebak : *${prefix}tebakangka <angka>*`, '',
      '👥 Bisa dimainkan bergantian oleh anggota grup. Permainan ini hanya untuk hiburan, tanpa taruhan atau uang sungguhan.'
    ].join('\n'), { icon: '🎮' }));
  },
};

export function gameSessions() { return sessions; }
export function quizQuestions() { return QUIZ; }
