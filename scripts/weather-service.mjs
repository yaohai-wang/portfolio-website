import {readFile, writeFile, mkdir, rename, stat} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';

import {WEATHER_REFRESH_INTERVAL_SECONDS, TOKYO, SOURCE, UNITS, MODEL_NOTE, finite, weatherDescription, tokyoDate, tokyoTimestamp, OPEN_METEO_URL, normalizeWeather, fetchTokyoWeather} from './weather-core.mjs';
export {WEATHER_REFRESH_INTERVAL_SECONDS, TOKYO, SOURCE, UNITS, MODEL_NOTE, finite, weatherDescription, tokyoDate, tokyoTimestamp, OPEN_METEO_URL, normalizeWeather, fetchTokyoWeather};
const MAX_BYTES = 512 * 1024;

const defaultSnapshotPath = fileURLToPath(new URL('../dist/data/desk-weather.json', import.meta.url));
export function createWeatherService({fetcher = fetch, clock = Date.now, snapshotPath = defaultSnapshotPath} = {}) {
  let snapshot = null, pending = null, diskRead = null, diskStamp = null;
  const base = () => ({location: {...TOKYO}, source: {...SOURCE}, units: {...UNITS}, refreshIntervalSeconds: WEATHER_REFRESH_INTERVAL_SECONDS});
  const validSnapshot = value => value && value.location?.timezone === TOKYO.timezone && value.location?.latitude === TOKYO.latitude && value.location?.longitude === TOKYO.longitude
    && Number.isFinite(Date.parse(value.generatedAt)) && Date.parse(value.generatedAt) <= clock() + 10 * 60_000
    && ['live', 'stale', 'unavailable'].includes(value.status) && Array.isArray(value.hourly) && value.hourly.length <= 24 && Array.isArray(value.daily) && value.daily.length <= 3
    && (value.status === 'unavailable' ? value.current === null : value.current && finite(value.current.temperature, -100, 70) !== null && Number.isFinite(Date.parse(value.current.time)) && Number.isFinite(Date.parse(value.updatedAt)));
  function readSnapshot() {
    if (diskRead) return diskRead;
    diskRead = (async () => {
      if (!snapshotPath) return;
      try {
        const metadata = await stat(snapshotPath), stamp = `${metadata.ino}:${metadata.size}:${metadata.mtimeMs}:${metadata.ctimeMs}`;
        if (stamp === diskStamp) return;
        diskStamp = stamp;
        if (metadata.size > MAX_BYTES) return;
        const value = JSON.parse(await readFile(snapshotPath, 'utf8'));
        if (validSnapshot(value) && (!snapshot || Date.parse(value.generatedAt) > Date.parse(snapshot.generatedAt))) snapshot = {...value, ...base()};
      } catch { /* Keep the last verified memory snapshot if a CLI replacement is absent or invalid. */ }
    })().finally(() => { diskRead = null; });
    return diskRead;
  }
  async function refresh() {
    const attempted = clock(), checkedAt = new Date(attempted).toISOString(); let next;
    try {
      const data = normalizeWeather(await fetchTokyoWeather({fetcher}), {now: clock()});
      next = {...base(), status: 'live', generatedAt: checkedAt, checkedAt, updatedAt: new Date(clock()).toISOString(), ...data};
    } catch (error) {
      next = snapshot?.current
        ? {...snapshot, ...base(), status: 'stale', generatedAt: checkedAt, checkedAt, error: `天气更新失败，保留上次数据：${error.message}`}
        : {...base(), status: 'unavailable', generatedAt: checkedAt, checkedAt, updatedAt: null, current: null, today: null, daily: [], hourly: [], note: MODEL_NOTE, error: `暂时无法获取东京天气：${error.message}`};
    }
    await readSnapshot();
    if (snapshot && Date.parse(snapshot.generatedAt) > attempted) return structuredClone(snapshot);
    snapshot = next;
    if (snapshotPath) {
      await mkdir(dirname(snapshotPath), {recursive: true});
      const temporary = `${snapshotPath}.${process.pid}.${randomUUID()}.tmp`;
      await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8'); await rename(temporary, snapshotPath);
    }
    return structuredClone(snapshot);
  }
  return async function getDeskWeather({force = false} = {}) {
    await readSnapshot();
    if (pending) return structuredClone(await pending);
    const now = clock(), generated = Date.parse(snapshot?.generatedAt), age = now - generated;
    if (!force && snapshot && age >= 0 && age < WEATHER_REFRESH_INTERVAL_SECONDS * 1000 && tokyoDate(generated) === tokyoDate(now)) return structuredClone(snapshot);
    pending = refresh();
    try { return structuredClone(await pending); } finally { pending = null; }
  };
}
export const getDeskWeather = createWeatherService();
