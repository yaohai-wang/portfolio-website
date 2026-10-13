import {readFile, writeFile, mkdir, rename, stat} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash, randomUUID} from 'node:crypto';

import {REFRESH_INTERVAL_SECONDS, NEWS_CATEGORIES, createNewsParsers, fetchFeedText, isChinaAiHeadline, newsRetentionMs} from './news-core.mjs';
export {REFRESH_INTERVAL_SECONDS, NEWS_CATEGORIES, fetchFeedText};
export const {decodeText, safeNewsUrl, parseFeed, parseWeibo, parseWeiboAggregation, selectNews, isAiHeadline} = createNewsParsers({itemId: value => createHash('sha256').update(value).digest('hex').slice(0, 16)});
const MAX_FEED_BYTES = 2 * 1024 * 1024;

const defaultSnapshotPath = fileURLToPath(new URL('../dist/data/desk-news.json', import.meta.url));
export function createNewsService({categories = NEWS_CATEGORIES, fetcher = fetch, clock = Date.now, snapshotPath = defaultSnapshotPath} = {}) {
  let snapshot = null, pending = null, diskRead = null, diskStamp = null;
  function validateSnapshot(stored) {
    const generated = Date.parse(stored?.generatedAt);
    if (!Number.isFinite(generated) || generated > clock() + 10 * 60_000 || !Array.isArray(stored.categories) || stored.categories.length !== categories.length) return null;
    const ids = new Set(stored.categories.map(category => category?.id));
    if (ids.size !== categories.length || !categories.every(category => ids.has(category.id))) return null;
    for (const category of stored.categories) {
      if (!['live', 'stale', 'unavailable'].includes(category.status) || !Array.isArray(category.items) || category.items.length > 10) return null;
      if (category.updatedAt !== null && !Number.isFinite(Date.parse(category.updatedAt))) return null;
      if (category.items.length && category.updatedAt === null) return null;
      if (category.items.some(item => !item || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500 || typeof item.source !== 'string' || !safeNewsUrl(item.url))) return null;
    }
    return {...stored, refreshIntervalSeconds: REFRESH_INTERVAL_SECONDS, categories: categories.map(definition => ({
      ...stored.categories.find(category => category.id === definition.id),
      label: definition.label, sourceUrl: definition.sourceUrl,
    }))};
  }
  function readSnapshot() {
    if (diskRead) return diskRead;
    diskRead = (async () => {
      if (!snapshotPath) return;
      try {
        const metadata = await stat(snapshotPath);
        // Inode changes detect atomic CLI replacements even when length and mtime match.
        const stamp = `${metadata.dev}:${metadata.ino}:${metadata.size}:${metadata.mtimeMs}:${metadata.ctimeMs}`;
        if (stamp === diskStamp) return;
        diskStamp = stamp;
        if (metadata.size > MAX_FEED_BYTES) return;
        const stored = validateSnapshot(JSON.parse(await readFile(snapshotPath, 'utf8')));
        if (stored && (!snapshot || Date.parse(stored.generatedAt) > Date.parse(snapshot.generatedAt))) snapshot = stored;
      } catch { /* Missing, invalid, or partially written file: keep the last verified in-memory snapshot. */ }
    })().finally(() => { diskRead = null; });
    return diskRead;
  }
  async function refresh() {
    const now = clock(), checkedAt = new Date(now).toISOString();
    const next = await Promise.all(categories.map(async category => {
      const candidate = snapshot?.categories.find(item => item.id === category.id);
      const old = candidate && now - Date.parse(candidate.updatedAt) < newsRetentionMs(category) ? candidate : null;
      const responses = await Promise.allSettled(category.feeds.map(async source => {
        const text = await fetchFeedText(source.url, {fetcher});
        const parsed = category.mode === 'weibo' ? parseWeibo(text) : parseFeed(text, source.name);
        return source.chinaOnly ? parsed.filter(item => isChinaAiHeadline(item.title)) : parsed;
      }));
      const candidates = responses.filter(r => r.status === 'fulfilled').flatMap(r => r.value);
      const relevant = category.topic === 'ai' ? candidates.filter(item => isAiHeadline(item.title)) : candidates;
      let items = selectNews(relevant, {now, maxAgeHours: category.maxAgeHours, ranked: category.mode === 'weibo'});
      const sources = category.feeds.map((source, index) => ({name: source.name,
        status: responses[index].status === 'fulfilled' ? 'ok' : 'failed',
        ...(responses[index].status === 'rejected' ? {error: responses[index].reason?.message || '读取失败'} : {}),
      }));
      let aggregation;
      // Only ask a public aggregate when the direct board fails or has too few entries.
      // Keep one provider's order intact rather than combining incompatible rankings.
      if (category.mode === 'weibo' && items.length < 10) {
        for (const source of category.fallbacks ?? []) {
          try {
            const text = await fetchFeedText(source.url, {fetcher});
            const alternate = selectNews(parseWeiboAggregation(text, source, checkedAt), {ranked: true, now});
            sources.push({name:source.name, status:alternate.length ? 'ok' : 'empty'});
            if (alternate.length > items.length) { items = alternate; aggregation = source; }
            if (items.length === 10) break;
          } catch (error) { sources.push({name:source.name, status:'failed', error:error.message}); }
        }
      }
      const base = {id: category.id, label: category.label, sourceUrl: category.sourceUrl, checkedAt, expectedCount: 10, sources};
      if (items.length) {
        const result = {...base, updatedAt: checkedAt, status: 'live', items};
        if (items.length < 10) result.note = `当前来源在最近 ${category.maxAgeHours} 小时内提供 ${items.length} 条${category.topic === 'ai' ? '明确与 AI 相关的新闻' : ''}，未以旧闻或无关内容补足。`;
        if (aggregation) {
          result.dataSource = aggregation.name;
          result.dataSourceUrl = aggregation.attributionUrl;
          result.aggregated = true;
          result.note = `榜单由 60s 公开聚合提供，保留微博原话题链接；上游未提供发布时间，显示本次抓取时间。${items.length < 10 ? `当前仅返回 ${items.length} 条。` : ''}`;
        }
        return result;
      }
      const reason = responses.find(r => r.status === 'rejected')?.reason?.message;
      const error = category.mode === 'weibo'
        ? '微博公开榜单暂时无法读取；可前往微博查看原榜。恢复后会自动更新。'
        : reason ? `暂时无法更新：${reason}` : `来源暂时没有最近 ${category.maxAgeHours} 小时内的新闻。`;
      // Preserve the actual last successful fetch time. Never turn a failed fetch into a fresh timestamp.
      if (old?.items?.length) return {...old, ...base, updatedAt: old.updatedAt, status: 'stale', error, items: old.items};
      return {...base, updatedAt: null, status: 'unavailable', error, items: []};
    }));
    // A heartbeat can finish while this process is fetching. Never overwrite its newer result with an older attempt.
    await readSnapshot();
    if (snapshot && Date.parse(snapshot.generatedAt) > now) return structuredClone(snapshot);
    snapshot = {generatedAt: checkedAt, refreshIntervalSeconds: REFRESH_INTERVAL_SECONDS, categories: next};
    if (snapshotPath) {
      await mkdir(dirname(snapshotPath), {recursive: true});
      const temporary = `${snapshotPath}.${process.pid}.${randomUUID()}.tmp`;
      await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
      await rename(temporary, snapshotPath);
    }
    return structuredClone(snapshot);
  }
  return async function getDeskNews({force = false} = {}) {
    await readSnapshot();
    if (pending) return structuredClone(await pending);
    const age = snapshot ? clock() - Date.parse(snapshot.generatedAt) : Infinity;
    const fresh = snapshot?.categories.every(category => category.status === 'live'
      ? clock() - Date.parse(category.updatedAt) < Math.min(REFRESH_INTERVAL_SECONDS * 1000, newsRetentionMs(category))
      : age < 60000);
    if (!force && snapshot && fresh && age >= 0 && age < REFRESH_INTERVAL_SECONDS * 1000) return structuredClone(snapshot);
    pending = refresh();
    try { return structuredClone(await pending); } finally { pending = null; }
  };
}
export const getDeskNews = createNewsService();
