import { describeWeather } from '../../services/tools/weather.js';
import { UserError } from '../../utils/errors.js';

export default {
  name: 'weather',
  aliases: ['cuaca'],
  category: 'TOOLS',
  description: 'Cuaca sekarang dan 3 hari ke depan (Open-Meteo, tanpa API key)',
  usage: '.weather <kota>',
  cooldown: 5,
  async run(ctx) {
    const city = ctx.rawArgs.trim();
    if (!city) throw new UserError(`Sebut kotanya, contoh: *${ctx.env.COMMAND_PREFIX}weather Padang*`);
    if (city.length > 80) throw new UserError('Nama kota terlalu panjang.');
    const { place, weather: w } = await ctx.app.weather.forCity(city);
    const c = w.current;
    const where = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
    const days = (w.daily?.time ?? []).map((d, i) => {
      const label = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
      return `• ${label}: ${Math.round(w.daily.temperature_2m_min[i])}–${Math.round(w.daily.temperature_2m_max[i])}°C, hujan ${w.daily.precipitation_probability_max[i] ?? 0}% — ${describeWeather(w.daily.weather_code[i])}`;
    });
    ctx.reply(
      `*Cuaca ${where}*\n${describeWeather(c.weather_code)}\n` +
        `🌡️ ${Math.round(c.temperature_2m)}°C (terasa ${Math.round(c.apparent_temperature)}°C)\n` +
        `💧 Kelembapan ${c.relative_humidity_2m}%  💨 Angin ${Math.round(c.wind_speed_10m)} km/j\n\n` +
        `*Prakiraan*\n${days.join('\n')}\n\n_Sumber: Open-Meteo_`,
    );
  },
};
