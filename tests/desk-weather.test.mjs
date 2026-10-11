import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {normalizeWeather, tokyoTimestamp, tokyoDate, fetchTokyoWeather, createWeatherService, WEATHER_REFRESH_INTERVAL_SECONDS, OPEN_METEO_URL} from '../scripts/weather-service.mjs';
const HOUR = 3_600_000;
const now = Date.parse('2026-10-11T08:07:00Z');
const rawTokyoTime = time => new Date(time + 9 * HOUR).toISOString().slice(0, 16);
function fixture(instant = now) {
  const midnight = Date.parse(`${tokyoDate(instant)}T00:00:00+09:00`);
  const dates = Array.from({length: 3}, (_, index) => tokyoDate(midnight + index * 24 * HOUR));
  return {
    timezone: 'Asia/Tokyo', utc_offset_seconds: 32400,
    current: {time: rawTokyoTime(instant - 7 * 60_000), interval: 900, temperature_2m: 23.7, apparent_temperature: 24.8, relative_humidity_2m: 60, is_day: 1, precipitation: 0, weather_code: 0, wind_speed_10m: 5.6},
    daily: {time: dates, weather_code: [0, 1, 2], temperature_2m_max: [25.8, 24.4, 24.3], temperature_2m_min: [15.3, 16.6, 16.9], sunrise: dates.map(date => `${date}T05:44`), sunset: dates.map(date => `${date}T17:12`), precipitation_probability_max: [0, 2, 6]},
    hourly: {time: Array.from({length: 72}, (_, index) => rawTokyoTime(midnight + index * HOUR)), temperature_2m: Array.from({length: 72}, (_, index) => 18 + index / 10), precipitation: Array(72).fill(0), precipitation_probability: Array(72).fill(0), weather_code: Array(72).fill(0)},
  };
}

test('Tokyo API uses the requested public endpoint, coordinates, variables and explicit units', () => {
  const url = new URL(OPEN_METEO_URL);
  assert.equal(url.origin, 'https://api.open-meteo.com');
  assert.equal(url.searchParams.get('latitude'), '35.6762');
  assert.equal(url.searchParams.get('longitude'), '139.6503');
  assert.equal(url.searchParams.get('timezone'), 'Asia/Tokyo');
  assert.ok(url.searchParams.get('current').includes('relative_humidity_2m'));
  assert.ok(url.searchParams.get('daily').includes('sunrise'));
  assert.equal(url.searchParams.get('wind_speed_unit'), 'kmh');
  assert.equal(url.searchParams.has('apikey'), false);
});

test('weather normalization preserves real numbers, Tokyo offsets and only the next 24 future hours', () => {
  const weather = normalizeWeather(fixture(), {now});
  assert.equal(weather.current.time, '2026-10-11T17:00+09:00');
  assert.equal(weather.current.temperature, 23.7);
  assert.equal(weather.current.humidity, 60);
  assert.equal(weather.current.isDay, true);
  assert.equal(weather.current.description, '晴');
  assert.equal(weather.today.date, '2026-10-11');
  assert.equal(Date.parse(weather.today.sunrise), Date.parse('2026-10-10T20:44:00Z'));
  assert.equal(weather.hourly.length, 24);
  assert.equal(weather.hourly[0].time, '2026-10-11T18:00+09:00');
  assert.equal(weather.hourly.at(-1).time, '2026-10-12T17:00+09:00');
  assert.ok(weather.hourly.every(hour => Date.parse(hour.time) >= now));
});

test('missing optional values stay null and zero values remain zero; invalid or stale current data are rejected', () => {
  const data = fixture(); data.current.relative_humidity_2m = null; data.hourly.precipitation_probability[18] = null;
  const weather = normalizeWeather(data, {now});
  assert.equal(weather.current.humidity, null);
  assert.equal(weather.current.precipitation, 0);
  assert.equal(weather.hourly[0].precipitationProbability, null);
  data.current.temperature_2m = 0; assert.equal(normalizeWeather(data, {now}).current.temperature, 0);
  data.current.temperature_2m = null; assert.throws(() => normalizeWeather(data, {now}), /温度/);
  assert.throws(() => normalizeWeather({...fixture(), timezone: 'UTC'}, {now}), /时区/);
  assert.throws(() => normalizeWeather(fixture(), {now: now + 4 * HOUR}), /过期/);
  assert.equal(tokyoTimestamp('javascript:alert(1)'), null);
});

test('network response limits and HTTP failures are surfaced', async () => {
  await assert.rejects(fetchTokyoWeather({fetcher: async () => new Response('bad', {status: 503})}), /503/);
  await assert.rejects(fetchTokyoWeather({fetcher: async () => new Response('too large', {headers: {'content-length': 1024 * 1024}})}), /大小/);
});

test('30-minute caching coalesces callers, refreshes at the boundary and returns isolated copies', async () => {
  assert.equal(WEATHER_REFRESH_INTERVAL_SECONDS, 1800);
  let clock = now, calls = 0;
  const get = createWeatherService({clock: () => clock, snapshotPath: null, fetcher: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 5)); return new Response(JSON.stringify(fixture(clock))); }});
  const [first] = await Promise.all([get(), get(), get({force: true})]);
  assert.equal(calls, 1); first.current.temperature = -99;
  clock = now + 1800 * 1000 - 1;
  assert.equal((await get()).current.temperature, 23.7); assert.equal(calls, 1);
  clock++;
  await get(); assert.equal(calls, 2);
});

test('crossing Tokyo midnight refreshes today even inside the 30-minute window', async () => {
  let clock = Date.parse('2026-10-11T23:50:00+09:00'), calls = 0;
  const get = createWeatherService({clock: () => clock, snapshotPath: null, fetcher: async () => { calls++; return new Response(JSON.stringify(fixture(clock))); }});
  assert.equal((await get()).today.date, '2026-10-11');
  clock = Date.parse('2026-10-12T00:01:00+09:00');
  assert.equal((await get()).today.date, '2026-10-12'); assert.equal(calls, 2);
});

test('failed refresh retains actual last-good weather and timestamp, while first-run failure invents no weather', async () => {
  let clock = now, failing = false;
  const fetcher = async () => { if (failing) throw new Error('offline'); return new Response(JSON.stringify(fixture(clock))); };
  const get = createWeatherService({clock: () => clock, snapshotPath: null, fetcher});
  const first = await get(); failing = true; clock += 31 * 60_000;
  const stale = await get();
  assert.equal(stale.status, 'stale'); assert.equal(stale.updatedAt, first.updatedAt);
  assert.deepEqual(stale.current, first.current); assert.deepEqual(stale.hourly, first.hourly);
  const empty = await createWeatherService({clock: () => clock, snapshotPath: null, fetcher})();
  assert.equal(empty.status, 'unavailable'); assert.equal(empty.current, null); assert.equal(empty.today, null); assert.deepEqual(empty.hourly, []);
});

test('atomic weather snapshots survive restart and the running server immediately sees a newer CLI update', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'desk-weather-test-'));
  try {
    const path = join(directory, 'weather.json'); let clock = now, calls = 0;
    const server = createWeatherService({clock: () => clock, snapshotPath: path, fetcher: async () => { calls++; return new Response(JSON.stringify(fixture(clock))); }});
    await server(); assert.equal(JSON.parse(await readFile(path, 'utf8')).status, 'live');
    clock += 60_000;
    const cli = createWeatherService({clock: () => clock, snapshotPath: path, fetcher: async () => { const data = fixture(clock); data.current.temperature_2m = 22.2; return new Response(JSON.stringify(data)); }});
    await cli({force: true});
    assert.equal((await server()).current.temperature, 22.2); assert.equal(calls, 1);
    const restarted = createWeatherService({clock: () => clock, snapshotPath: path, fetcher: async () => { throw new Error('unexpected network'); }});
    assert.equal((await restarted()).current.temperature, 22.2);
  } finally { await rm(directory, {recursive: true, force: true}); }
});
