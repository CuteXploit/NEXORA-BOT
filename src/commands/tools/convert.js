import { convertUnit, isKnownUnit, listUnits } from '../../services/tools/units.js';
import { formatNumber } from '../../utils/safeMath.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'convert',
  aliases: ['konversi'],
  category: 'TOOLS',
  description: 'Konversi satuan dan mata uang (kurs dari API yang dikonfigurasi)',
  usage: '.convert <jumlah> <dari> <ke> (mis. .convert 10 km mi, .convert 100 usd idr)',
  cooldown: 3,
  async run(ctx) {
    const [amountRaw, fromRaw, toRaw] = ctx.args.filter((a) => a.toLowerCase() !== 'to' && a.toLowerCase() !== 'ke');
    if (!amountRaw || !fromRaw || !toRaw) {
      ctx.reply(
        `Contoh: *${ctx.env.COMMAND_PREFIX}convert 10 km mi*, *${ctx.env.COMMAND_PREFIX}convert 30 c f*, *${ctx.env.COMMAND_PREFIX}convert 100 usd idr*\n\n*Satuan:*\n${listUnits().join('\n')}\n\nMata uang: kode 3 huruf (usd, idr, eur, jpy, ...)`,
      );
      return;
    }
    const amount = Number(String(amountRaw).replace(',', '.'));
    if (!Number.isFinite(amount)) throw new UserError('Jumlah harus berupa angka.');

    if (isKnownUnit(fromRaw) && isKnownUnit(toRaw)) {
      let r;
      try {
        r = convertUnit(amount, fromRaw, toRaw);
      } catch (err) {
        throw new UserError(`❌ ${err.message}`);
      }
      ctx.reply(`🔁 ${formatNumber(amount)} ${fromRaw} = *${formatNumber(Number(r.value.toPrecision(10)))} ${toRaw}*`);
      return;
    }
    if (/^[a-zA-Z]{3}$/.test(fromRaw) && /^[a-zA-Z]{3}$/.test(toRaw)) {
      const r = await ctx.app.currency.convert(amount, fromRaw, toRaw);
      const fmt = (n) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
      ctx.reply(`💱 ${fmt(amount)} ${fromRaw.toUpperCase()} = *${fmt(r.value)} ${toRaw.toUpperCase()}*\n_Kurs 1 ${fromRaw.toUpperCase()} = ${r.rate} ${toRaw.toUpperCase()} (kurs referensi, bukan kurs transaksi)_`);
      return;
    }
    throw new UserError(`Satuan "${fromRaw}" atau "${toRaw}" tidak dikenal. Ketik *${ctx.env.COMMAND_PREFIX}convert* untuk daftar.`);
  },
};
