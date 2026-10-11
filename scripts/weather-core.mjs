import {fetchBoundedText} from './desk-fetch-core.mjs';

export const WEATHER_REFRESH_INTERVAL_SECONDS = 1800;
export const TOKYO = Object.freeze({name: '东京', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo'});
export const SOURCE = Object.freeze({name: 'Open-Meteo', url: 'https://open-meteo.com/', documentationUrl: 'https://open-meteo.com/en/docs', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/'});
export const UNITS = Object.freeze({temperature: '°C', precipitation: 'mm', windSpeed: 'km/h', humidity: '%', precipitationProbability: '%'});
const MAX_BYTES = 512 * 1024;
const HOUR = 3_600_000;
export const MODEL_NOTE = '天气来自 Open-Meteo 模型估算与预报；数值时间为模型有效时间，更新时间为本次抓取时间。';
const WMO = {0: '晴', 1: '大致晴朗', 2: '局部多云', 3: '阴', 45: '雾', 48: '雾凇', 51: '小毛毛雨', 53: '中等毛毛雨', 55: '强毛毛雨', 56: '轻微冻毛毛雨', 57: '强冻毛毛雨', 61: '小雨', 63: '中雨', 65: '大雨', 66: '轻微冻雨', 67: '强冻雨', 71: '小雪', 73: '中雪', 75: '大雪', 77: '米雪', 80: '小阵雨', 81: '中等阵雨', 82: '强阵雨', 85: '小阵雪', 86: '大阵雪', 95: '雷雨', 96: '雷雨伴小冰雹', 97: '强雷雨', 99: '雷雨伴大冰雹'};
export const weatherDescription = code => WMO[code] ?? '天气情况未知';
export const tokyoDate = milliseconds => new Date(milliseconds + 9 * HOUR).toISOString().slice(0, 10);
export const finite = (value, min = -Infinity, max = Infinity) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
const code = value => Number.isInteger(value) && value >= 0 && value <= 99 ? value : null;
export function tokyoTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return null;
  const time = `${value}+09:00`;
  return Number.isFinite(Date.parse(time)) ? time : null;
}
const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
forecastUrl.search = new URLSearchParams({
  latitude: String(TOKYO.latitude), longitude: String(TOKYO.longitude), timezone: TOKYO.timezone,
  current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max',
  hourly: 'temperature_2m,precipitation,precipitation_probability,weather_code', forecast_days: '3',
  temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm',
});
export const OPEN_METEO_URL = forecastUrl.href;

export function normalizeWeather(data, {now = Date.now()} = {}) {
  if (!data || data.error || data.timezone !== TOKYO.timezone || data.utc_offset_seconds !== 32400) throw new Error('天气源返回错误或不一致的东京时区');
  const time = tokyoTimestamp(data.current?.time), temperature = finite(data.current?.temperature_2m, -100, 70);
  if (!time || temperature === null) throw new Error('天气源缺少有效的当前温度或时间');
  const modelAge = now - Date.parse(time);
  if (modelAge > 3 * HOUR || modelAge < -30 * 60_000) throw new Error('天气源的当前数据时间已过期或异常');
  const currentCode = code(data.current.weather_code);
  const current = {
    time, temperature, apparentTemperature: finite(data.current.apparent_temperature, -120, 100),
    humidity: finite(data.current.relative_humidity_2m, 0, 100), isDay: data.current.is_day === 1 ? true : data.current.is_day === 0 ? false : null,
    precipitation: finite(data.current.precipitation, 0), weatherCode: currentCode, description: weatherDescription(currentCode),
    windSpeed: finite(data.current.wind_speed_10m, 0), intervalSeconds: finite(data.current.interval, 1),
  };
  const daily = (Array.isArray(data.daily?.time) ? data.daily.time : []).flatMap((date, index) => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const weatherCode = code(data.daily.weather_code?.[index]);
    return [{date, weatherCode, description: weatherDescription(weatherCode),
      temperatureMax: finite(data.daily.temperature_2m_max?.[index], -100, 70), temperatureMin: finite(data.daily.temperature_2m_min?.[index], -100, 70),
      sunrise: tokyoTimestamp(data.daily.sunrise?.[index]), sunset: tokyoTimestamp(data.daily.sunset?.[index]),
      precipitationProbabilityMax: finite(data.daily.precipitation_probability_max?.[index], 0, 100)}];
  }).slice(0, 3);
  const hourly = (Array.isArray(data.hourly?.time) ? data.hourly.time : []).flatMap((rawTime, index) => {
    const time = tokyoTimestamp(rawTime);
    if (!time || Date.parse(time) < now) return [];
    return [{time, temperature: finite(data.hourly.temperature_2m?.[index], -100, 70),
      precipitation: finite(data.hourly.precipitation?.[index], 0), precipitationProbability: finite(data.hourly.precipitation_probability?.[index], 0, 100),
      weatherCode: code(data.hourly.weather_code?.[index])}];
  }).sort((a, b) => Date.parse(a.time) - Date.parse(b.time)).filter((item, index, array) => index === 0 || item.time !== array[index - 1].time).slice(0, 24);
  const today = daily.find(day => day.date === tokyoDate(now)) ?? null;
  return {current, today, daily, hourly, note: MODEL_NOTE + (hourly.length < 24 ? ` 当前来源仅提供 ${hourly.length} 个未来小时的预报。` : '') + (!today ? ' 当前来源暂未提供东京今日预报。' : '')};
}

export async function fetchTokyoWeather({fetcher = fetch, timeoutMs = 8000} = {}) {
  return JSON.parse(await fetchBoundedText(OPEN_METEO_URL, {fetcher, timeoutMs, maxBytes: MAX_BYTES, label: '天气源', headers: {
    Accept: 'application/json', 'User-Agent': 'YaohaiDeskWeather/1.0 (personal weather display)',
  }}));
}
