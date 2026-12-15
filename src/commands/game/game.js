import { chatCard } from '../../utils/chatDesign.js';

export default {
  name: 'game',
  aliases: ['games'],
  category: 'GAME',
  description: 'Lihat daftar game dan cara bermain di chat atau grup',
  usage: '.game',
  cooldown: 2,
  feature: 'game',
  async run(ctx) {
    const p = ctx.env.COMMAND_PREFIX;
    ctx.reply(
      chatCard(
        'Game Center',
        [
          '*🧠 TEBAK & KUIS* (jawab dengan ' + `*${p}jawab*)`,
          `┃ *${p}quiz* [kategori] — kuis ${'umum, sains, geografi, sejarah, teknologi, matematika'}`,
          `┃ *${p}tebakbendera* — tebak negara dari emoji bendera`,
          `┃ *${p}peribahasa* — lengkapi peribahasa`,
          `┃ *${p}tebakan* — tebak-tebakan klasik`,
          `┃ *${p}acakkata* — susun huruf yang diacak`,
          `┃ *${p}mtk* [mudah|sedang|sulit] — hitung cepat`,
          '',
          '*🎯 PERMAINAN LANGSUNG*',
          `┃ *${p}tebakangka* [mudah|sedang|sulit] — tebak angka rahasia`,
          `┃ *${p}hangman* — tebak kata per huruf (6 nyawa)`,
          `┃ *${p}wordle* — tebak kata 5 huruf, 6 kesempatan`,
          `┃ *${p}xo* — tic-tac-toe lawan bot`,
          `┃ *${p}suit* <batu|gunting|kertas> — lawan bot`,
          '',
          '*🎉 SERU-SERUAN*',
          `┃ *${p}truth* / *${p}dare* — tantangan untuk grup`,
          `┃ *${p}dadu* [jumlah] • *${p}koin* • *${p}pilih* a, b, c`,
          '',
          '*🛟 BANTUAN & SKOR*',
          `┃ *${p}hint* — petunjuk • *${p}nyerah* — akhiri game`,
          `┃ *${p}top* — papan skor`,
          '',
          '👥 Di grup, semua anggota bisa ikut menjawab. Game hanya untuk hiburan, tanpa taruhan atau uang sungguhan.',
        ].join('\n'),
        { icon: '🎮' },
      ),
    );
  },
};
