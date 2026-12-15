import { UserError, HttpError } from '../../utils/errors.js';
import { retry } from '../../utils/retry.js';

const WMO = {
  0: 'Cerah ☀️', 1: 'Cerah berawan 🌤️', 2: 'Berawan sebagian ⛅', 3: 'Mendung ☁️',
  45: 'Berkabut 🌫️', 48: 'Kabut es 🌫️', 51: 'Gerimis ringan 🌦️', 53: 'Gerimis 🌦️', 55: 'Gerimis lebat 🌧️',
  61: 'Hujan ringan 🌧️', 63: 'Hujan sedang 🌧️', 65: 'Hujan lebat 🌧️', 66: 'Hujan es ringan 🌧️', 67: 'Hujan es lebat 🌧️',
  71: 'Salju ringan 🌨️', 73: 'Salju sedang 🌨️', 75: 'Salju lebat ❄️', 77: 'Butiran salju ❄️',
  80: 'Hujan lokal ringan 🌦️', 81: 'Hujan lokal sedang 🌧️', 82: 'Hujan lokal deras ⛈️',
  85: 'Salju lokal 🌨️', 86: 'Salju lokal lebat 🌨️', 95: 'Badai petir ⛈️', 96: 'Badai petir + es ⛈️', 99: 'Badai petir + es lebat ⛈️',
};
export const describeWeather = (code) => WMO[code] ?? `Kode cuaca ${code}`;

async function getJson(fetchImpl, url) {
  return retry(async () => {
    let res;
    try {
      res = await fetchImpl(url, { signal: AbortSignal.timeout(10000) });
    } catch (err) {
      throw new HttpError(err.message, { retryable: true });
    }
    if (!res.ok) throw new HttpError(`HTTP ${res.status}`, { status: res.status, retryable: res.status >= 500 || res.status === 429 });
    return res.json();
  }, { tries: 3, baseMs: 500 });
}

/** Cuaca lewat Open-Meteo (tanpa API key). */
export class WeatherService {
  constructor({ env, fetchImpl = globalThis.fetch }) {
    this.env = env;
    this.fetch = fetchImpl;
  }

  async forCity(city) {
    const g = `${this.env.OPEN_METEO_GEOCODING_URL}?name=${encodeURIComponent(city)}&count=1&language=id&format=json`;
    let geo;
    try {
      geo = await getJson(this.fetch, g);
    } catch {
      throw new UserError('Layanan cuaca sedang tidak bisa dihubungi. Coba lagi nanti.');
    }
    const place = geo?.results?.[0];
    if (!place) throw new UserError(`Kota "${city}" tidak ditemukan. Coba ejaan lain atau tambahkan negara.`);
    const f =
      `${this.env.OPEN_METEO_FORECAST_URL}?latitude=${place.latitude}&longitude=${place.longitude}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
      `&timezone=auto&forecast_days=3`;
    let w;
    try {
      w = await getJson(this.fetch, f);
    } catch {
      throw new UserError('Layanan cuaca sedang tidak bisa dihubungi. Coba lagi nanti.');
    }
    return { place, weather: w };
  }
}
