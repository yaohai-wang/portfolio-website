import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorker} from '../workers/desk-chat/index.js';
import {createDeskDataHandler, validateNewsSeed} from '../workers/desk-chat/desk-data.js';
import {NEWS_CATEGORIES, createNewsParsers, fetchFeedText} from '../scripts/news-core.mjs';
import {OPEN_METEO_URL, tokyoDate} from '../scripts/weather-core.mjs';
import {fetchBoundedText} from '../scripts/desk-fetch-core.mjs';

const initial = Date.parse('2026-10-11T08:07:00Z');
const rawTokyoTime = time => new Date(time + 9 * 3600000).toISOString().slice(0, 16);
const request = (kind, suffix = '', options) => new Request(`https://kai.example/api/desk-${kind}${suffix}`, options);
const weather = now => ({
  timezone: 'Asia/Tokyo', utc_offset_seconds: 32400,
  current: {time: rawTokyoTime(now), temperature_2m: 23.7, weather_code: 0, is_day: 1},
  daily: {time: [tokyoDate(now)], temperature_2m_max: [25], temperature_2m_min: [17]},
  hourly: {time: [rawTokyoTime(now + 3600000)], temperature_2m: [24]},
});
const rss = (url, now) => `<rss><channel><item><title>中国 AI update ${new URL(url).pathname}</title><link>https://example.org/${encodeURIComponent(url)}</link><pubDate>${new Date(now).toUTCString()}</pubDate></item></channel></rss>`;
function fakeCache(clock) {
  const entries = new Map();
  return {
    entries,
    async put(key, response) {
      const seconds = Number(response.headers.get('cache-control').match(/max-age=(\d+)/)?.[1] ?? 0);
      entries.set(key.url, {response: response.clone(), expires: clock() + seconds * 1000});
    },
    async match(key) {
      const entry = entries.get(key.url);
      return entry && entry.expires > clock() ? entry.response.clone() : undefined;
    },
  };
}
function fixture() {
  let now = initial, fail = () => false;
  const calls = [];
  const allow = new Set([OPEN_METEO_URL, ...NEWS_CATEGORIES.flatMap(category => [...category.feeds, ...(category.fallbacks || [])].map(source => source.url))]);
  const fetcher = async url => {
    assert.ok(allow.has(url), `Unexpected upstream ${url}`); calls.push(url);
    if (fail(url)) throw new Error('offline');
    if (url === OPEN_METEO_URL) return Response.json(weather(now));
    if (url.includes('weibo.com/ajax')) return Response.json({data: {realtime: Array.from({length: 10}, (_, i) => ({word: `话题${i}`}))}});
    if (NEWS_CATEGORIES.find(category => category.id === 'weibo').fallbacks.some(source => source.url === url)) return Response.json({code: 200, data: Array.from({length: 10}, (_, i) => ({title: `聚合话题${i}`, link: `https://s.weibo.com/weibo?q=${i}`}))});
    return new Response(rss(url, now));
  };
  const clock = () => now, cache = fakeCache(clock);
  return {clock, cache, calls, fetcher, setNow(value) {now = value;}, setFailure(fn) {fail = fn;}, handler: () => createDeskDataHandler({clock, cache, fetcher})};
}

test('public routes preserve CORS allowlist, reject writes, and never invoke AI or chat rate binding', async () => {
  const f = fixture(), worker = createWorker({dataHandler: f.handler()});
  const env = {ALLOWED_ORIGINS: 'https://portfolio.example', get AI() {throw new Error('AI must not be accessed');}, get CHAT_RATE_LIMITER() {throw new Error('AI limiter must not be accessed');}};
  const blocked = await worker.fetch(request('weather', '', {headers: {Origin: 'https://unrelated.example'}}), env);
  assert.equal(blocked.status, 403); assert.equal(f.calls.length, 0);
  const preflight = await worker.fetch(request('news', '', {method: 'OPTIONS', headers: {Origin: 'https://portfolio.example'}}), env);
  assert.equal(preflight.status, 204); assert.equal(f.calls.length, 0);
  const denied = await worker.fetch(request('news', '', {method: 'POST', headers: {Origin: 'https://portfolio.example'}}), env);
  assert.equal(denied.status, 405); assert.equal(f.calls.length, 0);
  const response = await worker.fetch(request('weather', '?url=https://evil.example/private', {headers: {Origin: 'https://portfolio.example'}}), env);
  assert.equal(response.status, 200); assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://portfolio.example');
  assert.equal(response.headers.get('Vary'), 'Origin'); assert.deepEqual(f.calls, [OPEN_METEO_URL]);
  assert.equal((await response.json()).status, 'live');
});

test('news cache coalesces cold requests; Weibo expires at two hours while articles remain fresh for six', async () => {
  const f = fixture(), get = f.handler();
  const [first, concurrent] = await Promise.all([get(request('news')), get(request('news'))]);
  const data = await first.json(), count = f.calls.length;
  assert.equal(data.categories.length, 5); assert.ok(data.categories.every(category => category.status === 'live'));
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=7200');
  assert.equal(concurrent.headers.get('X-Desk-Cache'), 'COALESCED');
  assert.equal(count, NEWS_CATEGORIES.flatMap(category => category.feeds).length);
  f.setNow(initial + 7200000 - 1);
  const hit = await f.handler()(request('news'));
  assert.equal(hit.headers.get('X-Desk-Cache'), 'HIT'); assert.equal(f.calls.length, count);
  f.setNow(initial + 7200000);
  await f.handler()(request('news')); assert.equal(f.calls.length, count + 1);
  assert.ok(f.calls.at(-1).includes('weibo.com/ajax'));
  f.setNow(initial + 21600000);
  await f.handler()(request('news')); assert.equal(f.calls.length, count * 2 + 1);
});

test('manual refresh is bounded once per minute even across isolates and arbitrary query strings', async () => {
  const f = fixture(); await f.handler()(request('news', '?refresh=1'));
  const count = f.calls.length;
  f.setNow(initial + 59000);
  const early = await f.handler()(request('news', '?refresh=1&nonce=anything'));
  assert.equal(early.headers.get('X-Desk-Cache'), 'COOLDOWN'); assert.equal(early.headers.get('Retry-After'), '1');
  assert.equal(f.calls.length, count);
  f.setNow(initial + 60000);
  await f.handler()(request('news', '?refresh=1')); assert.equal(f.calls.length, count * 2);
  assert.ok([...f.cache.entries.keys()].every(url => !url.includes('?')));
});

test('reopening news bypasses the six-hour cache and exposes refresh cooldown to the website', async () => {
  const f = fixture(), worker = createWorker({dataHandler: f.handler()});
  const env = {ALLOWED_ORIGINS: 'https://portfolio.example'};
  const open = () => worker.fetch(request('news', '?refresh=1', {headers: {Origin: 'https://portfolio.example'}}), env);
  const first = await (await open()).json(), count = f.calls.length;
  f.setNow(initial + 60000);
  const refreshed = await (await open()).json();
  assert.equal(f.calls.length, count * 2);
  assert.ok(refreshed.categories.every(category => category.updatedAt === new Date(initial + 60000).toISOString()));
  assert.notEqual(refreshed.generatedAt, first.generatedAt);
  const cooldown = await open();
  assert.equal(cooldown.headers.get('Retry-After'), '60');
  assert.match(cooldown.headers.get('Access-Control-Expose-Headers'), /Retry-After/);
});

test('failed news category retains its original items and success timestamp, then retries alone after 60s', async () => {
  const f = fixture(), first = await (await f.handler()(request('news'))).json();
  const old = first.categories.find(category => category.id === 'architecture');
  f.setNow(initial + 21600000); f.setFailure(url => url.includes('archdaily') || url.includes('dezeen'));
  const failed = await f.handler()(request('news')), data = await failed.json();
  const stale = data.categories.find(category => category.id === 'architecture');
  assert.equal(stale.status, 'stale'); assert.equal(stale.updatedAt, old.updatedAt); assert.deepEqual(stale.items, old.items);
  assert.equal(failed.headers.get('Cache-Control'), 'public, max-age=60');
  assert.ok(data.categories.filter(category => category.id !== 'architecture').every(category => category.status === 'live'));
  const calls = f.calls.length;
  f.setNow(initial + 21600000 + 59000); await f.handler()(request('news')); assert.equal(f.calls.length, calls);
  f.setNow(initial + 21600000 + 60000); f.setFailure(() => false);
  const recovered = await (await f.handler()(request('news'))).json();
  assert.equal(f.calls.length, calls + 2);
  assert.equal(recovered.categories.find(category => category.id === 'architecture').status, 'live');
  assert.equal(recovered.categories.find(category => category.id === 'world-ai').updatedAt, data.categories.find(category => category.id === 'world-ai').updatedAt);
});

test('Weibo aggregate retains attribution, and first-run total failures invent no news', async () => {
  const f = fixture(); f.setFailure(url => url.includes('weibo.com/ajax'));
  const data = await (await f.handler()(request('news'))).json();
  const weibo = data.categories.find(category => category.id === 'weibo');
  assert.equal(weibo.aggregated, true); assert.equal(weibo.dataSourceUrl, 'https://docs.60s-api.viki.moe/7306811m0');
  assert.ok(weibo.items.every(item => item.observedAt && !item.publishedAt));
  const offline = fixture(); offline.setFailure(() => true);
  const empty = await (await offline.handler()(request('news'))).json();
  assert.ok(empty.categories.every(category => category.status === 'unavailable' && category.updatedAt === null && category.items.length === 0));
});

test('independent AI, Japan and Weibo sources survive failures of the original providers', async () => {
  const f = fixture();
  f.setFailure(url => /news\.google\.com|news\.web\.nhk|weibo\.com\/ajax|60s\.crystelf/.test(url));
  const data = await (await f.handler()(request('news', '?refresh=1'))).json();
  assert.ok(data.categories.every(category => category.status === 'live' && category.items.length));
  assert.ok(data.categories.find(category => category.id === 'world-ai').sources.some(source => source.name === 'Google News' && source.status === 'failed'));
  assert.match(data.categories.find(category => category.id === 'weibo').dataSource, /烟雨/);
  assert.ok(data.categories.find(category => category.id === 'japan').items.every(item => item.source === '朝日新聞'));
});

test('Worker bounds pending upstream reads and releases every slot on source errors', async () => {
  const f = fixture(); let active = 0, peak = 0;
  const fetcher = async url => {
    active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    if (url.includes('google.com')) throw new Error('source failed');
    return f.fetcher(url);
  };
  const get = createDeskDataHandler({fetcher,clock:f.clock,cache:f.cache});
  const result = await (await get(request('news'))).json();
  assert.ok(peak <= 4); assert.equal(active, 0);
  assert.ok(result.categories.every(category => category.status === 'live'));
});

test('expired Weibo seed cannot return yesterday’s ranking after all live sources fail', async () => {
  const f = fixture(), seed = await (await f.handler()(request('news'))).json();
  const time = initial + 7200000;
  const get = createDeskDataHandler({newsSeed:seed, clock:()=>time, cache:fakeCache(()=>time), fetcher:async()=>{throw new Error('offline');}});
  const data = await (await get(request('news'))).json();
  const weibo = data.categories.find(category => category.id === 'weibo');
  assert.equal(weibo.status, 'unavailable'); assert.deepEqual(weibo.items, []);
  assert.ok(data.categories.filter(category => category.id !== 'weibo').every(category => category.status === 'stale'));
});

test('weather caches thirty minutes, preserves stale values and retries failures after 60s', async () => {
  const f = fixture(), firstResponse = await f.handler()(request('weather')), first = await firstResponse.json();
  assert.equal(firstResponse.headers.get('Cache-Control'), 'public, max-age=1800');
  f.setNow(initial + 1799000); await f.handler()(request('weather')); assert.equal(f.calls.length, 1);
  f.setNow(initial + 1800000); f.setFailure(() => true);
  const response = await f.handler()(request('weather')), stale = await response.json();
  assert.equal(stale.status, 'stale'); assert.equal(stale.updatedAt, first.updatedAt); assert.deepEqual(stale.current, first.current);
  assert.equal(response.headers.get('Cache-Control'), 'public, max-age=60');
  f.setNow(initial + 1859000); await f.handler()(request('weather')); assert.equal(f.calls.length, 2);
  f.setNow(initial + 1860000); f.setFailure(() => false);
  assert.equal((await (await f.handler()(request('weather'))).json()).status, 'live'); assert.equal(f.calls.length, 3);
});

test('weather refreshes at Tokyo midnight and unavailable weather keeps null facts', async () => {
  const f = fixture(); f.setNow(Date.parse('2026-10-11T23:50:00+09:00'));
  const first = await f.handler()(request('weather'));
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=600');
  f.setNow(Date.parse('2026-10-12T00:01:00+09:00'));
  const next = await (await f.handler()(request('weather'))).json();
  assert.equal(next.today.date, '2026-10-12'); assert.equal(f.calls.length, 2);
  const offline = fixture(); offline.setFailure(() => true);
  const empty = await (await offline.handler()(request('weather'))).json();
  assert.equal(empty.status, 'unavailable'); assert.equal(empty.current, null); assert.equal(empty.updatedAt, null);
});

test('portable upstream reader limits headers, streamed bytes, UTF-8 boundaries and stalled bodies', async () => {
  await assert.rejects(fetchBoundedText('https://example.org', {fetcher: async () => new Response('x', {headers: {'Content-Length': 2097153}})}), /大小/);
  await assert.rejects(fetchBoundedText('https://example.org', {fetcher: async () => new Response(new Uint8Array(2097153))}), /大小/);
  const bytes = new TextEncoder().encode('东京');
  const decoded = await fetchBoundedText('https://example.org', {fetcher: async () => new Response(new ReadableStream({start(controller) {for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close();}}))});
  assert.equal(decoded, '东京');
  let cancelled = false;
  await assert.rejects(fetchBoundedText('https://example.org', {timeoutMs: 5, fetcher: async () => new Response(new ReadableStream({cancel() {cancelled = true;}}))}), /超时/);
  assert.equal(cancelled, true);
});

test('Worker parsing has explicit item and one-MiB source bounds while Node defaults remain unchanged', async () => {
  const xml = `<rss>${Array.from({length: 1000}, (_, i) => `<item><title>AI news ${i}</title><link>https://example.org/${i}</link><pubDate>${new Date(initial + i * 1000).toUTCString()}</pubDate></item>`).join('')}</rss>`;
  const bounded = createNewsParsers({maxFeedItems: 60, maxWeiboItems: 100});
  const items = bounded.parseFeed(xml);
  assert.equal(items.length, 60); assert.equal(items.at(-1).title, 'AI news 59');
  assert.equal(createNewsParsers().parseFeed(xml).length, 1000);
  assert.equal(bounded.parseWeibo(JSON.stringify({data: {realtime: Array.from({length: 150}, (_, i) => ({word: `话题 ${i}`}))}})).length, 100);
  const oversized = async () => new Response('oversized', {headers: {'Content-Length': 1024 * 1024 + 1}});
  await assert.rejects(fetchFeedText('https://example.org', {fetcher: oversized, maxBytes: 1024 * 1024}), /大小/);
  const get = createDeskDataHandler({fetcher: oversized, clock: () => initial, cache: fakeCache(() => initial)});
  assert.ok((await (await get(request('news'))).json()).categories.every(category => category.status === 'unavailable'));
});

test('Worker public data import graph has no Node filesystem, Buffer or file URL dependency', async () => {
  const seen = new Set();
  async function inspect(url) {
    if (seen.has(url.href)) return; seen.add(url.href);
    const source = await readFile(url, 'utf8');
    assert.doesNotMatch(source, /(?:from\s*['"]node:|\bBuffer\.|fileURLToPath|process\.)/);
    for (const match of source.matchAll(/from\s*['"]([^'"]+)['"]/g)) if (match[1].startsWith('.')) await inspect(new URL(match[1], url));
  }
  await inspect(new URL('../workers/desk-chat/desk-data.js', import.meta.url));
  assert.ok(seen.size >= 4);
});

test('verified bundled seed remains stale with original timestamps after a real failed first refresh', async () => {
  const f = fixture(), seed = await (await f.handler()(request('news'))).json();
  const original = structuredClone(seed), instant = initial + 3600000;
  let calls = 0;
  const cache = fakeCache(() => instant);
  // The prior release's empty cache must not suppress the first v2 refresh.
  await cache.put(new Request('https://kai.example/__desk-data-v1/news/fresh'), Response.json({version: 1, kind: 'news', attemptedAt: instant, expiresAt: instant + 60000,
    data: {...seed, categories: seed.categories.map(category => ({...category, status: 'unavailable', updatedAt: null, items: []}))}}, {headers: {'Cache-Control': 'public,max-age=60'}}));
  const get = createDeskDataHandler({clock: () => instant, cache, newsSeed: seed, fetcher: async () => {calls++; throw new Error('upstream unavailable');}});
  const result = await get(request('news')), data = await result.json();
  assert.equal(result.headers.get('X-Desk-Cache'), 'REFRESH'); assert.equal(calls, NEWS_CATEGORIES.flatMap(category => [...category.feeds, ...(category.fallbacks || [])]).length);
  data.categories.forEach((category, index) => {
    assert.equal(category.status, 'stale'); assert.equal(category.updatedAt, seed.categories[index].updatedAt);
    assert.deepEqual(category.items, seed.categories[index].items);
  });
  assert.deepEqual(seed, original);
  const live = await (await createDeskDataHandler({clock: f.clock, cache: fakeCache(f.clock), newsSeed: seed, fetcher: f.fetcher})(request('news'))).json();
  assert.ok(live.categories.every(category => category.status === 'live'));
});

test('seed rejects unsafe or future snapshots, and seven-day-old cached articles expire instead of persisting forever', async () => {
  const f = fixture(), seed = await (await f.handler()(request('news'))).json();
  const unsafe = structuredClone(seed); unsafe.categories[0].items[0].url = 'javascript:alert(1)';
  assert.equal(validateNewsSeed(unsafe, initial), null);
  assert.equal(validateNewsSeed({...seed, generatedAt: new Date(initial + 3600000).toISOString()}, initial), null);
  assert.equal(validateNewsSeed(seed, initial + 7 * 86400000), null);
  let now = initial + 7 * 86400000 - 1000;
  const get = createDeskDataHandler({clock: () => now, cache: fakeCache(() => now), newsSeed: seed, fetcher: async () => {throw new Error('offline');}});
  const before = await get(request('news'));
  assert.equal(before.headers.get('Cache-Control'), 'public, max-age=1');
  const beforeData = await before.json();
  assert.ok(beforeData.categories.filter(category => category.id !== 'weibo').every(category => category.status === 'stale'));
  assert.equal(beforeData.categories.find(category => category.id === 'weibo').status, 'unavailable');
  now += 1000;
  const after = await (await get(request('news'))).json();
  assert.ok(after.categories.every(category => category.status === 'unavailable' && category.updatedAt === null && category.items.length === 0));
});
