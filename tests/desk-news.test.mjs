import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rename, stat, utimes, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseFeed, parseWeibo, parseWeiboAggregation, selectNews, safeNewsUrl, fetchFeedText, createNewsService, isAiHeadline, REFRESH_INTERVAL_SECONDS} from '../scripts/news-service.mjs';
import {isChinaAiHeadline} from '../scripts/news-core.mjs';

const now = Date.parse('2026-10-11T06:00:00Z');
const rss = (title = 'AI news', link = 'https://example.org/story', date = 'Sun, 11 Oct 2026 05:00:00 GMT') => `<?xml version="1.0"?><rss><channel><item><title><![CDATA[${title}]]></title><link>${link}</link><pubDate>${date}</pubDate><source>News &amp; Research</source></item></channel></rss>`;
const config = [{id: 'world-ai', label: '世界 AI', maxAgeHours: 72, sourceUrl: 'https://example.org', feeds: [{name: 'Example', url: 'https://example.org/feed'}]}];

test('Chinese fallback feeds require both an AI headline and a domestic subject', async () => {
  assert.equal(isChinaAiHeadline('OpenAI 发布新产品'), false);
  const category = {...config[0], id:'china-ai', topic:'ai', feeds:[{name:'国内科技源',url:'https://example.org/feed',chinaOnly:true}]};
  const xml = `<rss><channel>${['DeepSeek 发布 AI 模型','OpenAI 发布 AI 模型','华为发布新耳机'].map((title,i)=>`<item><title>${title}</title><link>https://example.org/${i}</link><pubDate>${new Date(now).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
  const get = createNewsService({categories:[category],snapshotPath:null,clock:()=>now,fetcher:async()=>new Response(xml)});
  assert.deepEqual((await get()).categories[0].items.map(item=>item.title), ['DeepSeek 发布 AI 模型']);
});

test('RSS preserves multilingual text and publication times, decodes source and strips HTML', () => {
  const items = parseFeed(rss('AI &amp; 建筑 &#x65B0;&#38395; <b>today</b> - News &amp; Research'));
  assert.deepEqual(items.map(({title, source, publishedAt, url}) => ({title, source, publishedAt, url})), [{title: 'AI & 建筑 新闻 today', source: 'News & Research', publishedAt: '2026-10-11T05:00:00.000Z', url: 'https://example.org/story'}]);
});

test('Atom links work and unsafe protocols, credential URLs, and XML entities are rejected', () => {
  const atom = `<feed><entry><title>模型更新</title><link rel="self" href="https://example.org/self"/><link rel="alternate" href="https://example.org/article?utm_source=test&amp;x=1"/><updated>2026-10-11T03:00:00Z</updated></entry></feed>`;
  assert.equal(parseFeed(atom, 'Official')[0].url, 'https://example.org/article?x=1');
  assert.equal(parseFeed(rss('Unsafe', 'javascript:alert(1)')).length, 0);
  assert.equal(safeNewsUrl('https://user:pass@example.org/path'), null);
  assert.throws(() => parseFeed('<!DOCTYPE rss [<!ENTITY xx SYSTEM "file:///etc/passwd">]><rss/>'), /XML/);
  assert.throws(() => parseFeed('<html>login required</html>'), /RSS/);
});

test('news selection deduplicates titles and URLs, excludes stale/future/undated items, caps at 10', () => {
  const stories = Array.from({length: 15}, (_, i) => ({title: `story ${i}`, url: `https://example.org/${i}`, publishedAt: new Date(now - i * 60000).toISOString(), source: 'Test'}));
  stories.push({...stories[0], url: 'https://other.example/duplicate'});
  stories.push({...stories[1], title: 'same URL'});
  stories.unshift({title: 'old', url: 'https://example.org/old', publishedAt: '2020-01-01', source: 'Test'});
  stories.unshift({title: 'future', url: 'https://example.org/future', publishedAt: '2027-01-01', source: 'Test'});
  stories.unshift({title: 'undated', url: 'https://example.org/unknown', source: 'Test'});
  const selected = selectNews(stories, {now});
  assert.equal(selected.length, 10);
  assert.equal(selected[0].title, 'story 0');
  assert.equal(new Set(selected.map(i => i.url)).size, 10);
  assert.ok(!selected.some(i => ['old', 'future', 'undated'].includes(i.title)));
});

test('Weibo retains actual order, removes ads and never fabricates missing titles', () => {
  const parsed = parseWeibo(JSON.stringify({data: {realtime: [{word: '真实热点'}, {is_ad: true, word: '广告'}, {}, {word_scheme: '另一个热点'}]}}));
  const items = selectNews(parsed, {ranked: true, now});
  assert.deepEqual(items.map(i => [i.title, i.rank]), [['真实热点', 1], ['另一个热点', 2]]);
  assert.ok(items.every(i => i.url.startsWith('https://s.weibo.com/weibo?q=')));
  assert.throws(() => parseWeibo('{"error":"Forbidden"}'), /公开热搜/);
});

const aggregationSource = {name: '微博热搜 · 60s 聚合', kind: '60s', url: 'https://60s.example.org/v2/weibo', attributionUrl: 'https://github.com/vikiboss/60s'};
const aggregateResponse = () => ({code: 200, data: Array.from({length: 12}, (_, index) => ({title: `话题 ${index + 1}`, link: `https://s.weibo.com/weibo?q=${index}`, hot_value: 1000 - index}))});
const weiboConfig = [{id: 'weibo', label: '微博热点', mode: 'weibo', maxAgeHours: 2, sourceUrl: 'https://s.weibo.com/top/summary', feeds: [{name: '微博热搜', url: 'https://weibo.com/ajax/side/hotSearch'}], fallbacks: [aggregationSource]}];

test('public Weibo aggregation retains attribution and observation time without inventing publication time', () => {
  const response = aggregateResponse();
  response.data.push({title: 'Unsafe', link: 'javascript:alert(1)'}, {title: 'Wrong destination', link: 'https://ad.example.org/'}, {});
  const items = parseWeiboAggregation(JSON.stringify(response), aggregationSource, new Date(now).toISOString());
  assert.equal(items.length, 12);
  assert.ok(items.every(item => item.source === '微博热搜 · 60s 聚合'));
  assert.ok(items.every(item => item.observedAt === new Date(now).toISOString() && !('publishedAt' in item)));
  assert.throws(() => parseWeiboAggregation('{"code":500,"data":[]}', aggregationSource, 'now'), /有效微博/);
});

test('Weibo uses the verified public aggregate after direct failure, preserves 10 ranks, and retains data if both fail', async () => {
  const calls = []; let failAll = false, time = now;
  const get = createNewsService({categories: weiboConfig, clock: () => time, snapshotPath: null, fetcher: async url => {
    calls.push(url);
    if (url.includes('weibo.com') || failAll) return new Response('Forbidden', {status: 403});
    return new Response(JSON.stringify(aggregateResponse()));
  }});
  const good = await get();
  assert.deepEqual(calls, ['https://weibo.com/ajax/side/hotSearch', aggregationSource.url]);
  assert.equal(good.categories[0].status, 'live');
  assert.equal(good.categories[0].aggregated, true);
  assert.equal(good.categories[0].items.length, 10);
  assert.deepEqual(good.categories[0].items.map(item => item.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  failAll = true; time += 60001;
  const stale = await get({force:true});
  assert.equal(stale.categories[0].status, 'stale');
  assert.equal(stale.categories[0].updatedAt, good.categories[0].updatedAt);
  assert.equal(stale.categories[0].dataSource, aggregationSource.name);
  assert.deepEqual(stale.categories[0].items, good.categories[0].items);
  time = now + 2 * 3600000;
  const expired = await get();
  assert.equal(expired.categories[0].status, 'unavailable');
  assert.deepEqual(expired.categories[0].items, []);
});

test('Weibo never requests aggregation when the direct source already supplies ten entries', async () => {
  const calls = [];
  const get = createNewsService({categories: weiboConfig, clock: () => now, snapshotPath: null, fetcher: async url => {
    calls.push(url);
    return new Response(JSON.stringify({data: {realtime: Array.from({length: 10}, (_, index) => ({word: `官方话题 ${index}`}))}}));
  }});
  const result = await get();
  assert.equal(calls.length, 1);
  assert.equal(result.categories[0].items.length, 10);
  assert.equal(result.categories[0].aggregated, undefined);
});

test('fetch bounds response size and reports source errors instead of parsing access pages', async () => {
  await assert.rejects(fetchFeedText('https://example.org', {fetcher: async () => new Response('Forbidden', {status: 403})}), /403/);
  await assert.rejects(fetchFeedText('https://example.org', {fetcher: async () => new Response('large', {headers: {'content-length': 3 * 1024 * 1024}})}), /大小/);
  await assert.rejects(fetchFeedText('file:///tmp/file'), /无效/);
});

test('cache coalesces concurrent refreshes and persists one atomic snapshot', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'desk-news-test-'));
  try {
    let calls = 0;
    const path = join(directory, 'news.json');
    const get = createNewsService({categories: config, clock: () => now, snapshotPath: path, fetcher: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 10)); return new Response(rss()); }});
    const results = await Promise.all([get(), get(), get({force: true})]);
    assert.equal(calls, 1);
    assert.equal(results[0].categories[0].status, 'live');
    results[0].categories[0].items[0].title = 'mutated client';
    assert.equal((await get()).categories[0].items[0].title, 'AI news');
    assert.equal(calls, 1);
    assert.equal(JSON.parse(await readFile(path, 'utf8')).categories[0].items[0].title, 'AI news');
    const restarted = createNewsService({categories: config, clock: () => now, snapshotPath: path, fetcher: async () => { throw new Error('should not fetch'); }});
    assert.equal((await restarted()).categories[0].status, 'live');
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('failure preserves last-good data and timestamp, and first-run failure is explicitly unavailable', async () => {
  let failing = false, time = now;
  const fetcher = async () => { if (failing) throw new Error('network offline'); return new Response(rss()); };
  const get = createNewsService({categories: config, clock: () => time, snapshotPath: null, fetcher});
  const good = await get();
  failing = true; time += REFRESH_INTERVAL_SECONDS * 1000 + 1;
  const stale = await get();
  assert.equal(stale.categories[0].status, 'stale');
  assert.equal(stale.categories[0].updatedAt, good.categories[0].updatedAt);
  assert.notEqual(stale.generatedAt, good.generatedAt);
  assert.deepEqual(stale.categories[0].items, good.categories[0].items);
  const empty = await createNewsService({categories: config, clock: () => now, snapshotPath: null, fetcher})();
  assert.equal(empty.categories[0].status, 'unavailable');
  assert.equal(empty.categories[0].updatedAt, null);
  assert.deepEqual(empty.categories[0].items, []);
});

test('AI categories require explicit AI headlines and report a short relevant list instead of generic technology filler', async () => {
  for (const title of ['AI-powered search updates', 'OpenAI’s latest release', 'Claude safety tests', '中国AI产业发展', '国产大模型发布', 'New neural network architecture']) assert.equal(isAiHeadline(title), true, title);
  for (const title of ['TechCrunch Disrupt ticket prices rise tonight', 'Hardware startup opens its first office', 'Fair trade market update']) assert.equal(isAiHeadline(title), false, title);
  const stories = ['TechCrunch Disrupt ticket prices rise tonight', 'OpenAI releases a new model', 'Shopping startup raises new funding'];
  const feed = `<rss><channel>${stories.map((title, i) => `<item><title>${title}</title><link>https://example.org/${i}</link><pubDate>Sun, 11 Oct 2026 05:00:00 GMT</pubDate></item>`).join('')}</channel></rss>`;
  const get = createNewsService({categories: config.map(category => ({...category, topic: 'ai'})), clock: () => now, snapshotPath: null, fetcher: async () => new Response(feed)});
  const category = (await get()).categories[0];
  assert.equal(category.items.length, 1);
  assert.equal(category.items[0].title, 'OpenAI releases a new model');
  assert.match(category.note, /1 条明确与 AI 相关/);
});

test('six-hour cache expires exactly at the boundary and forced refresh still works inside the window', async () => {
  assert.equal(REFRESH_INTERVAL_SECONDS, 21600);
  let time = now, calls = 0;
  const get = createNewsService({categories: config, clock: () => time, snapshotPath: null, fetcher: async () => { calls++; return new Response(rss()); }});
  await get();
  time = now + 21600 * 1000 - 1;
  await get(); assert.equal(calls, 1);
  time++;
  await get(); assert.equal(calls, 2);
  time++;
  await get({force: true}); assert.equal(calls, 3);
});

test('a running server sees an atomic CLI snapshot update immediately and ignores older or invalid replacements', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'desk-news-cli-test-'));
  try {
    const path = join(directory, 'news.json'); let time = now, serverCalls = 0;
    const server = createNewsService({categories: config, clock: () => time, snapshotPath: path, fetcher: async () => { serverCalls++; return new Response(rss('AI server snapshot')); }});
    const old = await server(); const previousStat = await stat(path);
    time += 60_000;
    // This independent service instance is the same forced-refresh path used by update-desk-news.mjs / heartbeat.
    const cli = createNewsService({categories: config, clock: () => time, snapshotPath: path, fetcher: async () => new Response(rss('AI CLI snapshot'))});
    const updated = await cli({force: true});
    await utimes(path, previousStat.atime, previousStat.mtime);
    const synchronized = await server();
    assert.equal(synchronized.generatedAt, updated.generatedAt);
    assert.equal(synchronized.categories[0].items[0].title, 'AI CLI snapshot');
    assert.equal(serverCalls, 1);
    await writeFile(`${path}.tmp`, JSON.stringify(old)); await rename(`${path}.tmp`, path);
    assert.equal((await server()).categories[0].items[0].title, 'AI CLI snapshot');
    const invalid = {...updated, generatedAt: new Date(time + 1).toISOString(), categories: [{...updated.categories[0], items: [{title: 'bad', url: 'javascript:alert(1)', source: 'bad'}]}]};
    await writeFile(`${path}.tmp`, JSON.stringify(invalid)); await rename(`${path}.tmp`, path);
    assert.equal((await server()).categories[0].items[0].title, 'AI CLI snapshot');
    await writeFile(`${path}.tmp`, '{broken JSON'); await rename(`${path}.tmp`, path);
    assert.equal((await server()).categories[0].items[0].title, 'AI CLI snapshot');
    assert.equal(serverCalls, 1);
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('an older in-flight fetch cannot overwrite a newer heartbeat snapshot', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'desk-news-race-test-'));
  try {
    const path = join(directory, 'news.json'); let time = now, release, started;
    const pendingFetch = new Promise(resolve => { release = resolve; });
    const startedFetch = new Promise(resolve => { started = resolve; });
    const server = createNewsService({categories: config, clock: () => time, snapshotPath: path, fetcher: async () => { started(); await pendingFetch; return new Response(rss('AI older attempt')); }});
    const waiting = server(); await startedFetch;
    time += 60_000;
    const cli = createNewsService({categories: config, clock: () => time, snapshotPath: path, fetcher: async () => new Response(rss('AI newer heartbeat'))});
    await cli({force: true});
    release();
    assert.equal((await waiting).categories[0].items[0].title, 'AI newer heartbeat');
    assert.equal(JSON.parse(await readFile(path, 'utf8')).categories[0].items[0].title, 'AI newer heartbeat');
  } finally { await rm(directory, {recursive: true, force: true}); }
});
