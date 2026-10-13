import {NEWS_CATEGORIES, REFRESH_INTERVAL_SECONDS, createNewsParsers, fetchFeedText, isChinaAiHeadline, newsRetentionMs} from '../../scripts/news-core.mjs';
import {TOKYO, SOURCE, UNITS, MODEL_NOTE, WEATHER_REFRESH_INTERVAL_SECONDS, tokyoDate, normalizeWeather, fetchTokyoWeather} from '../../scripts/weather-core.mjs';
import bundledNewsSeed from '../../dist/data/desk-news.json' with {type: 'json'};

// Bound per-source parsing work for the Free plan; retain feed order before ranking.
const {parseFeed, parseWeibo, parseWeiboAggregation, selectNews, isAiHeadline, safeNewsUrl} = createNewsParsers({maxFeedItems: 60, maxWeiboItems: 100});
const MAX_WORKER_FEED_BYTES = 1024 * 1024;
// Workers permit six connections waiting for headers. Leave room for redirects,
// weather and cache reads; hold each slot until the response body is consumed.
let activeFeeds = 0;
const waitingFeeds = [];
async function readFeed(url, fetcher, deadline) {
  if (activeFeeds >= 4) await new Promise(resolve => waitingFeeds.push(resolve));
  else activeFeeds++;
  try {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error('本次新闻更新已超时');
    return await fetchFeedText(url, {fetcher, timeoutMs:Math.min(6000, remaining), maxBytes:MAX_WORKER_FEED_BYTES});
  }
  finally {
    if (waitingFeeds.length) waitingFeeds.shift()();
    else activeFeeds--;
  }
}
export const DATA_PATHS = new Set(['/api/desk-news', '/api/desk-weather']);
export const FAILED_RETRY_SECONDS = 60;
export const MANUAL_REFRESH_SECONDS = 60;
const RETAIN_SECONDS = 7 * 86400;
const weatherBase = () => ({location: {...TOKYO}, source: {...SOURCE}, units: {...UNITS}, refreshIntervalSeconds: WEATHER_REFRESH_INTERVAL_SECONDS});

/** A bundled, verified public snapshot is only a stale fallback, never a live hit. */
export function validateNewsSeed(snapshot, now = Date.now()) {
  const generated = Date.parse(snapshot?.generatedAt);
  if (!Number.isFinite(generated) || generated > now + 600000 || now - generated >= RETAIN_SECONDS * 1000
    || !Array.isArray(snapshot.categories) || snapshot.categories.length !== NEWS_CATEGORIES.length) return null;
  const categories = [];
  for (const definition of NEWS_CATEGORIES) {
    const matches = snapshot.categories.filter(category => category?.id === definition.id);
    if (matches.length !== 1) return null;
    const category = matches[0], updated = Date.parse(category.updatedAt);
    if (!Array.isArray(category.items) || category.items.length > 10
      || category.items.some(item => !item || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500
        || typeof item.source !== 'string' || !item.source.trim() || !safeNewsUrl(item.url))) return null;
    const usable = category.items.length > 0 && Number.isFinite(updated) && updated <= now + 600000 && now - updated < newsRetentionMs(definition);
    categories.push({...structuredClone(category), label: definition.label, sourceUrl: definition.sourceUrl,
      status: usable ? 'stale' : 'unavailable', updatedAt: usable ? category.updatedAt : null, items: usable ? structuredClone(category.items) : []});
  }
  return {generatedAt: snapshot.generatedAt, refreshIntervalSeconds: REFRESH_INTERVAL_SECONDS, categories};
}

async function refreshNews(previous, {now, fetcher, force}) {
  const checkedAt = new Date(now).toISOString();
  const deadline = Date.now() + 24000;
  const categories = await Promise.all(NEWS_CATEGORIES.map(async category => {
    const candidate = previous?.categories.find(item => item.id === category.id);
    const old = candidate && now - Date.parse(candidate.updatedAt) < newsRetentionMs(category) ? candidate : null;
    // A failing category retries sooner without re-requesting successful sources.
    if (!force && old?.status === 'live' && now - Date.parse(old.updatedAt) < REFRESH_INTERVAL_SECONDS * 1000) return old;
    const responses = await Promise.allSettled(category.feeds.map(async source => {
      const text = await readFeed(source.url, fetcher, deadline);
      const parsed = category.mode === 'weibo' ? parseWeibo(text) : parseFeed(text, source.name);
      return source.chinaOnly ? parsed.filter(item => isChinaAiHeadline(item.title)) : parsed;
    }));
    const candidates = responses.filter(result => result.status === 'fulfilled').flatMap(result => result.value);
    const relevant = category.topic === 'ai' ? candidates.filter(item => isAiHeadline(item.title)) : candidates;
    let items = selectNews(relevant, {now, maxAgeHours: category.maxAgeHours, ranked: category.mode === 'weibo'});
    const sources = category.feeds.map((source, index) => ({name: source.name,
      status: responses[index].status === 'fulfilled' ? 'ok' : 'failed',
      ...(responses[index].status === 'rejected' ? {error: responses[index].reason?.message || '读取失败'} : {}),
    }));
    let aggregation;
    if (category.mode === 'weibo' && items.length < 10) {
      for (const source of category.fallbacks ?? []) {
        try {
          const alternate = selectNews(parseWeiboAggregation(await readFeed(source.url, fetcher, deadline), source, checkedAt), {ranked: true, now});
          sources.push({name:source.name, status:alternate.length ? 'ok' : 'empty'});
          if (alternate.length > items.length) { items = alternate; aggregation = source; }
          if (items.length === 10) break;
        } catch (error) { sources.push({name:source.name, status:'failed', error:error.message}); }
      }
    }
    const base = {id: category.id, label: category.label, sourceUrl: category.sourceUrl, checkedAt, expectedCount: 10, sources};
    if (items.length) {
      const result = {...base, updatedAt: checkedAt, status: 'live', items};
      if (items.length < 10) result.note = `当前读取的来源内容中，最近 ${category.maxAgeHours} 小时内有 ${items.length} 条${category.topic === 'ai' ? '明确与 AI 相关的新闻' : '新闻'}，未以旧闻或无关内容补足。`;
      if (aggregation) Object.assign(result, {
        dataSource: aggregation.name, dataSourceUrl: aggregation.attributionUrl, aggregated: true,
        note: `榜单由 60s 公开聚合提供，保留微博原话题链接；上游未提供发布时间，显示本次抓取时间。${items.length < 10 ? `当前仅返回 ${items.length} 条。` : ''}`,
      });
      return result;
    }
    const error = category.mode === 'weibo' ? '微博公开榜单暂时无法读取；可前往微博查看原榜。恢复后会自动更新。' : '来源暂时无法更新或没有时限内的新闻，稍后重试。';
    return old?.items?.length
      ? {...old, ...base, status: 'stale', updatedAt: old.updatedAt, items: old.items, error}
      : {...base, status: 'unavailable', updatedAt: null, items: [], error};
  }));
  return {generatedAt: checkedAt, refreshIntervalSeconds: REFRESH_INTERVAL_SECONDS, categories};
}

async function refreshWeather(previous, {now, fetcher, clock}) {
  const checkedAt = new Date(now).toISOString();
  try {
    const data = normalizeWeather(await fetchTokyoWeather({fetcher}), {now: clock()});
    return {...weatherBase(), status: 'live', generatedAt: checkedAt, checkedAt, updatedAt: new Date(clock()).toISOString(), ...data};
  } catch {
    return previous?.current
      ? {...previous, ...weatherBase(), status: 'stale', generatedAt: checkedAt, checkedAt, error: '天气更新失败，保留上次数据；稍后重试。'}
      : {...weatherBase(), status: 'unavailable', generatedAt: checkedAt, checkedAt, updatedAt: null, current: null, today: null, daily: [], hourly: [], note: MODEL_NOTE, error: '暂时无法获取东京天气；稍后重试。'};
  }
}

function validEnvelope(value, kind, now) {
  if (!value || value.version !== 1 || value.kind !== kind || !Number.isFinite(value.attemptedAt) || value.attemptedAt > now + 600000 || !Number.isFinite(value.expiresAt)) return false;
  const data = value.data;
  if (!Number.isFinite(Date.parse(data?.generatedAt))) return false;
  if (kind === 'weather') return data.location?.timezone === TOKYO.timezone && ['live', 'stale', 'unavailable'].includes(data.status) && Array.isArray(data.daily) && Array.isArray(data.hourly)
    && (data.status === 'unavailable' ? data.current === null : Number.isFinite(data.current?.temperature) && Number.isFinite(Date.parse(data.updatedAt)));
  return Array.isArray(data.categories) && data.categories.length === NEWS_CATEGORIES.length && NEWS_CATEGORIES.every(definition => {
    const category = data.categories.find(item => item.id === definition.id);
    return category && ['live', 'stale', 'unavailable'].includes(category.status) && Array.isArray(category.items) && category.items.length <= 10
      && (!category.items.length || Number.isFinite(Date.parse(category.updatedAt)))
      && category.items.every(item => typeof item.title === 'string' && item.title.trim() && typeof item.source === 'string' && safeNewsUrl(item.url));
  });
}

function nextRefresh(data, kind, now) {
  if (kind === 'news') return Math.min(...data.categories.map(category => category.status === 'live'
    ? Date.parse(category.updatedAt) + Math.min(REFRESH_INTERVAL_SECONDS * 1000, newsRetentionMs(category))
    : Math.min(now + FAILED_RETRY_SECONDS * 1000, category.items.length ? Date.parse(category.updatedAt) + newsRetentionMs(category) : Infinity)));
  if (data.status !== 'live') return now + FAILED_RETRY_SECONDS * 1000;
  const nextMidnight = Date.parse(`${tokyoDate(now)}T00:00:00+09:00`) + 86400000;
  return Math.min(now + WEATHER_REFRESH_INTERVAL_SECONDS * 1000, nextMidnight);
}

/** Fixed public sources only. Cache API is regional and best-effort, not durable storage. */
export function createDeskDataHandler({fetcher = fetch, clock = Date.now, cache: suppliedCache, newsSeed = bundledNewsSeed} = {}) {
  const memory = new Map(), pending = new Map();
  function cache() { return suppliedCache ?? globalThis.caches?.default; }
  // Source changes and shorter Weibo retention must not reuse old six-hour envelopes.
  function key(origin, kind, lane) { return new Request(`${origin}/__desk-data-${kind === 'news' ? 'v3' : 'v1'}/${kind}/${lane}`); }
  async function readCached(origin, kind) {
    const candidates = [memory.get(`${origin}/${kind}`)];
    if (cache()) {
      for (const lane of ['fresh', 'last']) {
        try {
          const response = await cache().match(key(origin, kind, lane));
          if (response) candidates.push(await response.json());
        } catch { /* Cache unavailability must not block public data. */ }
      }
    }
    return candidates.filter(value => validEnvelope(value, kind, clock())).sort((a, b) => b.attemptedAt - a.attemptedAt)[0] ?? null;
  }
  async function save(origin, kind, envelope) {
    memory.set(`${origin}/${kind}`, envelope);
    if (!cache()) return;
    const ttl = Math.max(1, Math.ceil((envelope.expiresAt - clock()) / 1000));
    await Promise.allSettled([
      cache().put(key(origin, kind, 'fresh'), Response.json(envelope, {headers: {'Cache-Control': `public, max-age=${ttl}`}})),
      cache().put(key(origin, kind, 'last'), Response.json(envelope, {headers: {'Cache-Control': `public, max-age=${RETAIN_SECONDS}`}})),
    ]);
  }
  function response(envelope, state, cooldown = 0) {
    const ttl = Math.max(0, Math.ceil((envelope.expiresAt - clock()) / 1000));
    return Response.json(envelope.data, {headers: {
      'Cache-Control': `public, max-age=${ttl}`, 'X-Desk-Cache': state,
      ...(cooldown ? {'Retry-After': String(cooldown)} : {}),
    }});
  }
  return async function handleDeskDataRequest(request) {
    const url = new URL(request.url);
    if (!DATA_PATHS.has(url.pathname)) return Response.json({error: 'not_found'}, {status: 404});
    if (request.method !== 'GET') return Response.json({error: 'method_not_allowed'}, {status: 405, headers: {Allow: 'GET, OPTIONS'}});
    const kind = url.pathname === '/api/desk-news' ? 'news' : 'weather';
    const id = `${url.origin}/${kind}`, force = url.searchParams.get('refresh') === '1';
    if (pending.has(id)) return response(await pending.get(id), 'COALESCED');
    // Reserve before reading Cache API, so concurrent cold requests share one refresh.
    let state = 'REFRESH', cooldown = 0;
    const work = (async () => {
      const previous = await readCached(url.origin, kind), now = clock();
      cooldown = previous && force ? Math.max(0, Math.ceil((previous.attemptedAt + MANUAL_REFRESH_SECONDS * 1000 - now) / 1000)) : 0;
      if (previous && ((!force && now < previous.expiresAt) || cooldown > 0)) {
        state = cooldown ? 'COOLDOWN' : 'HIT'; return previous;
      }
      const data = kind === 'news'
        ? await refreshNews(previous?.data ?? validateNewsSeed(newsSeed, now), {now, fetcher, force})
        : await refreshWeather(previous?.data, {now, fetcher, clock});
      const envelope = {version: 1, kind, attemptedAt: now, expiresAt: nextRefresh(data, kind, clock()), data};
      await save(url.origin, kind, envelope);
      return envelope;
    })();
    pending.set(id, work);
    try { return response(await work, state, cooldown); }
    finally { pending.delete(id); }
  };
}

export const handleDeskDataRequest = createDeskDataHandler();
