import { applyOptIn } from '../../middleware/optin.js';

export default {
  name: 'start',
  aliases: ['optin'],
  category: 'PRIVASI',
  description: 'Setuju menerima pesan yang bot mulai sendiri (pengingat)',
  usage: '.start',
  cooldown: 3,
  public: true,
  async run(ctx) {
    applyOptIn(ctx.app, ctx.user);
    ctx.reply(ctx.t('opted_in'));
  },
};
