import {fetchBoundedText} from './desk-fetch-core.mjs';

export const REFRESH_INTERVAL_SECONDS = 21600;
const MAX_FEED_BYTES = 2 * 1024 * 1024;
const HOUR = 3_600_000;
const google = (q, language = 'en-US', country = 'US', edition = 'US:en') => {
  const url = new URL('https://news.google.com/rss/search');
  url.search = new URLSearchParams({q, hl: language, gl: country, ceid: edition});
  return url.href;
};

export const NEWS_CATEGORIES = [
  {id: 'world-ai', label: '世界 AI', topic: 'ai', maxAgeHours: 72, sourceUrl: 'https://news.google.com/search?q=artificial%20intelligence', feeds: [
    {name: 'TechCrunch', url: 'https://techcrunch.com/category/artificial-intelligence/feed/'},
    {name: 'The Verge', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml'},
    {name: 'Google News', url: google('("artificial intelligence" OR "AI" OR OpenAI OR Anthropic) (site:reuters.com OR site:apnews.com OR site:theverge.com OR site:techcrunch.com OR site:bbc.com OR site:ft.com OR site:arstechnica.com) when:2d')},
  ]},
  {id: 'china-ai', label: '中国 AI', topic: 'ai', maxAgeHours: 72, sourceUrl: 'https://news.google.com/search?q=中国%20人工智能', feeds: [
    {name: '量子位', url: 'https://www.qbitai.com/feed', chinaOnly: true},
    {name: 'IT之家', url: 'https://www.ithome.com/rss/', chinaOnly: true},
    {name: 'Google 新闻', url: google('(人工智能 OR 大模型 OR DeepSeek OR 智谱 OR 通义 OR 豆包 OR 文心) 中国 when:2d', 'zh-CN', 'CN', 'CN:zh-Hans')},
  ]},
  {id: 'architecture', label: '建筑', maxAgeHours: 168, sourceUrl: 'https://www.archdaily.com/', feeds: [
    {name: 'ArchDaily', url: 'https://www.archdaily.com/rss'},
    {name: 'Dezeen', url: 'https://www.dezeen.com/architecture/feed/'},
  ]},
  {id: 'weibo', label: '微博热点', mode: 'weibo', maxAgeHours: 2, sourceUrl: 'https://s.weibo.com/top/summary?cate=realtimehot', feeds: [
    {name: '微博热搜', url: 'https://weibo.com/ajax/side/hotSearch'},
  ], fallbacks: [
    // Public instances listed by the upstream maintainer; the demo host challenges server requests.
    {name: '微博热搜 · 60s / Crystelf', url: 'https://60s.crystelf.top/v2/weibo', kind: '60s', attributionUrl: 'https://docs.60s-api.viki.moe/7306811m0'},
    {name: '微博热搜 · 60s / 烟雨', url: 'https://api.elysiayanyu.top/v2/weibo', kind: '60s', attributionUrl: 'https://docs.60s-api.viki.moe/7306811m0'},
  ]},
  {id: 'japan', label: '日本', maxAgeHours: 72, sourceUrl: 'https://news.web.nhk/newsweb/', feeds: [
    {name: '朝日新聞', url: 'https://www.asahi.com/rss/asahi/newsheadlines.rdf'},
    {name: 'NHK · 社会', url: 'https://news.web.nhk/n-data/conf/na/rss/cat1.xml'},
    {name: 'NHK · 政治', url: 'https://news.web.nhk/n-data/conf/na/rss/cat4.xml'},
    {name: 'NHK · 経済', url: 'https://news.web.nhk/n-data/conf/na/rss/cat5.xml'},
  ]},
];

// A Chinese-language technology feed is not necessarily about China's AI industry.
export function isChinaAiHeadline(title) {
  return /中国|国内|国产|北京|上海|深圳|杭州|华为|阿里|腾讯|百度|字节|小米|科大讯飞|商汤|旷视|智谱|通义|千问|豆包|文心|混元|阶跃|月之暗面|百川|MiniMax|DeepSeek|Qwen|Kimi|GLM|盘古|昇腾|寒武纪|摩尔线程|沐曦|壁仞/iu.test(title);
}
export const newsRetentionMs = category => (category.mode === 'weibo' || category.id === 'weibo' ? 2 * HOUR : 7 * 24 * HOUR);

// Node supplies its existing SHA-256 IDs; Workers use the canonical URL as a stable ID.
export function createNewsParsers({itemId = value => value, maxFeedItems = Infinity, maxWeiboItems = Infinity} = {}) {
const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…'};
function decodeText(value = '') {
  return String(value).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code) => {
      if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? entity;
      const number = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff) ? String.fromCodePoint(number) : '';
    }).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
function safeNewsUrl(value) {
  try {
    const url = new URL(decodeText(value));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (/^utm_|^(fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    return url.href;
  } catch { return null; }
}
const tag = (xml, name) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}\\s*>`, 'i'))?.[1] ?? '';
const isoDate = value => { const n = Date.parse(decodeText(value)); return Number.isFinite(n) ? new Date(n).toISOString() : undefined; };

// Only extract RSS/Atom fields. No document evaluation, external entities, or HTML rendering.
function parseFeed(xml, fallbackSource = '新闻来源') {
  if (typeof xml !== 'string' || new TextEncoder().encode(xml).byteLength > MAX_FEED_BYTES) throw new Error('新闻源内容超出大小限制');
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('新闻源包含不支持的 XML 声明');
  if (!/<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(xml)) throw new Error('新闻源没有返回有效 RSS / Atom');
  const items = [];
  let scanned = 0;
  for (const match of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi)) {
    if (scanned++ >= maxFeedItems) break;
    const body = match[2];
    let title = decodeText(tag(body, 'title'));
    const atomLinks = [...body.matchAll(/<link\s([^>]+?)\/?\s*>/gi)];
    const atomLink = atomLinks.find(m => !/rel=["'](?:self|enclosure)["']/i.test(m[1]))?.[1].match(/href=["']([^"']+)["']/i)?.[1];
    const url = safeNewsUrl(tag(body, 'link') || atomLink || '');
    const source = decodeText(tag(body, 'source')) || fallbackSource;
    const publishedAt = isoDate(tag(body, 'pubDate') || tag(body, 'published') || tag(body, 'updated') || tag(body, 'dc:date'));
    if (!title || !url) continue;
    if (title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3).trim();
    items.push({id: itemId(url), title: title.slice(0, 500), url, source: source.slice(0, 160), ...(publishedAt ? {publishedAt} : {})});
  }
  return items;
}

function parseWeibo(text) {
  const data = JSON.parse(text);
  const list = data?.data?.realtime ?? data?.data?.band_list;
  if (!Array.isArray(list)) throw new Error('微博没有返回公开热搜数据');
  return list.slice(0, maxWeiboItems).filter(item => !item.is_ad && !item.is_ad_pos && typeof (item.word || item.word_scheme) === 'string').map((item, index) => {
    const title = decodeText(item.word || item.word_scheme);
    const url = `https://s.weibo.com/weibo?q=${encodeURIComponent(title)}`;
    return {id: itemId(url), title, url, source: '微博热搜', rank: index + 1};
  }).filter(item => item.title);
}

function parseWeiboAggregation(text, source, observedAt) {
  const data = JSON.parse(text);
  if (source.kind !== '60s' || data.code !== 200 || !Array.isArray(data.data)) throw new Error('聚合源没有返回有效微博榜单');
  return data.data.slice(0, maxWeiboItems).flatMap((item, index) => {
    if (typeof item.title !== 'string') return [];
    const title = decodeText(item.title).slice(0, 500), url = safeNewsUrl(item.link);
    // The verified public aggregator supplies original Weibo topic links, never a third-party ad destination.
    if (!title || !url || !['s.weibo.com', 'weibo.com', 'www.weibo.com', 'm.weibo.cn'].includes(new URL(url).hostname)) return [];
    return [{id: itemId(url), title, url, source: source.name, rank: index + 1, observedAt,
      ...(Number.isFinite(item.hot_value) && item.hot_value >= 0 ? {heat: item.hot_value} : {})}];
  });
}

function selectNews(items, {now = Date.now(), maxAgeHours = 72, ranked = false, limit = 10} = {}) {
  const sorted = ranked ? [...items] : [...items].filter(item => {
    const time = Date.parse(item.publishedAt);
    return Number.isFinite(time) && time <= now + 10 * 60_000 && now - time <= maxAgeHours * HOUR;
  }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const seenUrls = new Set(), seenTitles = new Set(), result = [];
  for (const item of sorted) {
    const url = safeNewsUrl(item.url);
    const key = decodeText(item.title).toLocaleLowerCase().replace(/[\p{P}\p{Z}]+/gu, '');
    if (!url || !key || seenUrls.has(url) || seenTitles.has(key)) continue;
    seenUrls.add(url); seenTitles.add(key);
    result.push({...item, url, id: itemId(url), ...(ranked ? {rank: result.length + 1} : {})});
    if (result.length === limit) break;
  }
  return result;
}

function isAiHeadline(title) {
  return /(?:^|[^a-z0-9])(?:AI|A\.I\.|AGI|LLMs?|GPT(?:[-\s]?\d+)?|OpenAI|ChatGPT|Anthropic|Claude|DeepSeek|Qwen|Gemini)(?=$|[^a-z0-9])|artificial intelligence|machine learning|neural networks?|large language models?|foundation models?|generative (?:models?|systems?|tools?)|人工智能|大模型|生成式|智能体|机器学习|深度学习|神经网络|智谱|通义|豆包|文心|混元|千问/iu.test(title);
}

  return {decodeText, safeNewsUrl, parseFeed, parseWeibo, parseWeiboAggregation, selectNews, isAiHeadline};
}

const {safeNewsUrl: safeFeedUrl} = createNewsParsers();
export async function fetchFeedText(url, {fetcher = fetch, timeoutMs = 8000, maxBytes = MAX_FEED_BYTES} = {}) {
  if (!safeFeedUrl(url)) throw new Error('无效新闻源地址');
  return fetchBoundedText(url, {fetcher, timeoutMs, maxBytes: Math.min(MAX_FEED_BYTES, maxBytes), label: '新闻源', headers: {
    Accept: 'application/rss+xml, application/atom+xml, application/json, text/xml;q=0.9',
    'User-Agent': 'YaohaiDeskNews/1.0 (+personal RSS reader)',
  }});
}
