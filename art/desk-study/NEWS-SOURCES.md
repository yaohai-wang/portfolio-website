# Desk news sources

Implementation: `scripts/news-service.mjs`; updater: `scripts/update-desk-news.mjs`.

The backend refreshes at most once every **6 hours** (`21600` seconds), following the user's updated preference, unless explicitly forced by the local updater. It persists an atomic snapshot in `dist/data/desk-news.json`. Failed categories retain their last successful items and `updatedAt`, with status `stale`. No items are invented to satisfy a count. `generatedAt` / `checkedAt` describe the fetch attempt; `publishedAt` is supplied only when the source provides an actual publication date.

Each API request performs a cheap filesystem metadata check (device, inode, size, modification/status-change time). A CLI/heartbeat's atomic replacement is read immediately if the metadata changes, validated, and adopted only if its `generatedAt` is newer. Older, invalid, oversized, or incomplete replacements cannot erase the running service's last verified snapshot. A fetch already in flight also checks for a newer heartbeat result before writing. Cached requests do not wait on upstream network calls. Each source has an 8-second timeout; the sequential Weibo direct/fallback chain takes at most about 16 seconds, so the front-end refresh request should allow 30 seconds.

## Sources

| Category | Public source | Selection |
| --- | --- | --- |
| World AI | Google News search RSS, restricted to Reuters, AP, The Verge, TechCrunch, BBC, FT, Ars Technica | AI query plus explicit AI/model/company keywords in the headline; query window 2 days; maximum accepted age 72 hours; newest 10 distinct titles/URLs |
| China AI | Google News Chinese search RSS | China plus AI / large model / Chinese model company query; explicit AI/model/company keywords required in the headline; query window 2 days; maximum accepted age 72 hours; newest 10 |
| Architecture | https://www.archdaily.com/rss and https://www.dezeen.com/architecture/feed/ | Source architecture news/projects, maximum age 7 days; newest 10 |
| Weibo | Direct public board https://weibo.com/ajax/side/hotSearch ; fallback https://60s.viki.moe/v2/weibo | One complete provider's top 10, preserving rank; no mixture of provider rankings |
| Japan | NHK RSS `https://news.web.nhk/n-data/conf/na/rss/cat1.xml`, `cat4.xml`, `cat5.xml` | Society, politics, economy; maximum age 72 hours; newest 10 |

Google News results retain their originating publisher attribution and the source's article link. NHK/ArchDaily/Dezeen are publisher-provided feeds. News bodies are not republished.

Generic technology/conference promotions (for example, a Disrupt ticket-price headline without an explicit AI subject) are excluded from both AI categories even if Google matches keywords elsewhere in the article. If fewer than 10 relevant recent headlines remain, the API returns the actual count and an explanatory note instead of filling the list with unrelated stories.

## Weibo public fallback verification — 2026-10-11

- The direct Weibo AJAX endpoint returned HTTP 403, and the normal public board returned the visitor verification page. No authentication or anti-bot mechanism was bypassed.
- The NewsNow public aggregation endpoint `https://newsnow.busiyi.world/api/s?id=weibo` returned HTTP 403. It is not used.
- The documented PHP 60s public instance `https://60s.lzw.me/?type=weibo` returned an empty list. It is not used.
- The 60s project's official public instance `https://60s.viki.moe/v2/weibo` returned HTTP 200 and a nonempty ranked list with original `s.weibo.com` topic links and numeric heat.
- Project and public-service provenance: https://github.com/vikiboss/60s and https://docs.60s-api.viki.moe/ . Public-instance guidance permits development/debug use and notes shared request limits; the local reader caches for 6 hours to keep traffic low. Production hosting should provision its own reliable data service if needed.
- Same-day topic spot checks against original Weibo posts: https://weibo.com/2/detail/5352757089274771 (大二专科生称靠切片三年赚七百万) and https://weibo.com/2/detail/5352841206303164 (国乒中国大满贯已失三冠). These checks establish current topic coverage; they do not independently establish the truth of every claim in social posts.
- The aggregate does not supply each topic's publication time. Items therefore use `observedAt` for our actual retrieval time and do **not** invent `publishedAt`. Each item is labelled `微博热搜 · 60s 聚合`. The category includes `aggregated: true`, `dataSource`, `dataSourceUrl`, and a note explaining this distinction.
- If the direct board provides 10 valid items, the fallback is not requested. If it fails, the public fallback is requested once; if both fail, the prior real snapshot remains marked `stale`.

## Validation

`node --test tests/desk-news.test.mjs`: 14 passing tests covering RSS/Atom parsing, original attribution and times, unsafe links, unsupported XML entities, deduplication and age windows, Weibo ad filtering and rankings, aggregate provenance, no invented publication time, direct-source preference, fallback and last-good retention, request bounds, concurrency, atomic persistence, cache reuse, AI relevance filtering and honest short lists, the exact 6-hour expiration boundary, immediate synchronization with a CLI's atomic snapshot replacement, rejection of invalid/older disk data, and preservation of a newer heartbeat result over an older in-flight fetch.
