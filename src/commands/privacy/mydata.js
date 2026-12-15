import fsp from 'node:fs/promises';
import { tempPath } from '../../utils/tempfiles.js';

export default {
  name: 'mydata',
  aliases: ['datasaya'],
  category: 'PRIVASI',
  description: 'Ekspor semua data Anda yang disimpan bot (file JSON)',
  usage: '.mydata',
  cooldown: 30,
  public: true,
  async run(ctx) {
    const data = ctx.app.repos.userData.export(ctx.user.id);
    const file = tempPath('json');
    try {
      await fsp.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
      await ctx.sendFile('document', file, { mime: 'application/json', filename: 'data-saya.json', caption: 'Ini data Anda yang tersimpan di bot.' });
    } finally {
      await fsp.rm(file, { force: true });
    }
  },
};
