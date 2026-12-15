import { applyOptOut } from '../../middleware/optin.js';

export default {
  name: 'stop',
  aliases: ['berhenti', 'unsubscribe', 'optout'],
  category: 'PRIVASI',
  description: 'Berhenti menerima pesan yang bot mulai sendiri',
  usage: '.stop',
  cooldown: 0,
  public: true,
  async run(ctx) {
    applyOptOut(ctx.app, ctx.user);
    ctx.reply(ctx.t('opted_out'));
  },
};
