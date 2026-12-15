import { formatCategory, formatMenuHeader, formatMenuFooter, categoryIcon } from '../../utils/menu.js';

export default {
  name: 'menu',
  aliases: ['m'],
  category: 'MAIN',
  description: 'Tampilkan daftar fitur bot dengan tampilan kategori',
  usage: '.menu [kategori|all]',
  cooldown: 2,
  public: true,
  async run(ctx) {
    const { app } = ctx;
    const prefix = app.env.COMMAND_PREFIX;
    const groups = app.registry.grouped({ isAdmin: ctx.isAdmin, repos: app.repos, includeDisabled: true });
    const arg = ctx.args[0]?.toUpperCase();

    if (arg && arg !== 'ALL') {
      const group = groups.find((item) => item.category === arg);
      if (!group) {
        ctx.reply(`Kategori *${arg}* tidak ditemukan.\n\nKategori tersedia: ${groups.map((item) => `${categoryIcon(item.category)} ${item.category}`).join('  •  ')}`);
        return;
      }
      ctx.reply(`${formatCategory(group, prefix)}\n\nKetik *${prefix}menu* untuk kembali ke menu utama.`);
      return;
    }

    const total = groups.reduce((sum, group) => sum + group.commands.length, 0);
    const head = formatMenuHeader(app.env.BOT_NAME, prefix, total, groups.length);

    if (!arg && app.adapter.supportsInteractive) {
      ctx.replyList(head, 'Pilih kategori fitur', [
        {
          title: 'JELAJAHI FITUR',
          rows: groups.map((group) => ({
            id: `cmd:${prefix}menu ${group.category}`,
            title: `${categoryIcon(group.category)} ${group.category}`,
            description: `${group.commands.length} fitur · ketuk untuk membuka`,
          })),
        },
      ]);
      return;
    }

    ctx.reply(`${head}\n\n${groups.map((group) => formatCategory(group, prefix)).join('\n\n')}\n\n${formatMenuFooter(prefix)}`);
  },
};
