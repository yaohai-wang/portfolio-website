const CATEGORIES = [
  ['world-ai', '世界 AI'],
  ['china-ai', '中国 AI'],
  ['architecture', '建筑'],
  ['weibo', '微博热点'],
  ['japan', '日本'],
];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(className, text, label) {
  const node = element('button', className, text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  return node;
}
function safeURL(value) {
  try { const url = new URL(value); return /^https?:$/.test(url.protocol) ? url.href : null; } catch { return null; }
}
function dateText(value, full = false) {
  if (!value || Number.isNaN(Date.parse(value))) return '时间未提供';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    ...(full ? { year: 'numeric' } : {}), hour12: false,
  }).format(new Date(value));
}
function normalize(payload) {
  if (!payload || !Array.isArray(payload.categories)) throw new Error('新闻数据格式不正确');
  const categories = CATEGORIES.map(([id, label]) => {
    const input = payload.categories.find(category => category.id === id);
    const seen = new Set();
    const items = (Array.isArray(input?.items) ? input.items : []).filter(item => {
      const url = safeURL(item?.url);
      if (!url || typeof item.title !== 'string' || !item.title.trim() || seen.has(url)) return false;
      seen.add(url); return true;
    }).slice(0, 10).map(item => ({
      title: item.title, url: safeURL(item.url), source: item.source || '原文来源',
      publishedAt: item.publishedAt, observedAt:item.observedAt, id: item.id || item.url,
    }));
    return { id, label, updatedAt: input?.updatedAt || payload.generatedAt,
      status: ['live', 'stale', 'unavailable'].includes(input?.status) ? input.status : 'unavailable',
      items, error: typeof input?.error === 'string' ? input.error : '', note:input?.note||'', sourceUrl:safeURL(input?.sourceUrl) };
  });
  return { generatedAt: payload.generatedAt, categories };
}

// Only a configured service origin is accepted, never an arbitrary request URL.
function serviceOrigin(base) {
  if (!base) return '';
  const url = new URL(base);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('The desk service API base must be an HTTPS origin or local preview origin');
  }
  return url.origin;
}
/** Mount into an untransformed 300 × 540 screen; the scene supplies its perspective. */
export function initDeskNews({ mount, panels, focusQuad, apiBase = '' }) {
  if (!mount || !panels) throw new Error('News requires a mount and panel controller');
  const apiOrigin = serviceOrigin(apiBase);
  let data = null, active = 'world-ai', pending = false, snapshot = false, networkError = false;
  let destroyed = false, opened = false, controller = null, requestId = 0, interval = null, retryTimer = null;
  let retryAfter = 0, lastFetched = 0;
  const activePage = () => !destroyed && !document.hidden;
  const visible = () => opened && activePage();
  const currentRequest = id => activePage() && id === requestId;
  // The empty hotspot leaves the original Blender screen artwork visible.
  const readButton = button('dn-screen-art', undefined, '新闻');
  mount.replaceChildren(readButton);

  const dialog = element('dialog', 'dn-dialog');
  dialog.setAttribute('aria-labelledby', 'desk-news-title');
  const readerHeader = element('header', 'dn-reader-header');
  const readerBrand = element('div', '');
  readerBrand.append(element('p', 'dn-eyebrow', 'THE DAILY DISPATCH'));
  const title = element('h2', '', '今日视野'); title.id = 'desk-news-title';
  readerBrand.append(title, element('p', 'dn-reader-intro', '五个视角，看看世界正在发生什么。'));
  const close = button('dn-close', '×', '关闭新闻');
  readerHeader.append(readerBrand, close);
  const readerTabs = makeTabs('dn-reader-tabs', '新闻分类');
  const readerMeta = element('div', 'dn-reader-meta');
  const update = element('p', 'dn-update'); update.setAttribute('role', 'status');
  const refreshButton = button('dn-refresh', '↻  刷新');
  readerMeta.append(update, refreshButton);
  const notice = element('p', 'dn-notice'); notice.hidden = true;
  const readerItems = element('ol', 'dn-reader-items');
  const foot = element('footer', 'dn-reader-foot', '进入网站即更新资讯 · 旧榜单过期后自动更新 · 标题点击后打开来源');
  dialog.append(readerHeader, readerTabs, readerMeta, notice, readerItems, foot);
  document.body.append(dialog);

  function makeTabs(className, label) {
    const nav = element('nav', className); nav.setAttribute('aria-label', label);
    CATEGORIES.forEach(([id, text]) => {
      const tab = button('dn-category', text); tab.dataset.newsCategory = id;
      tab.setAttribute('aria-pressed', String(active === id));
      tab.addEventListener('click', () => {
        active = id; render();
      });
      nav.append(tab);
    });
    return nav;
  }
  function usable(category) {
    if (!category) return category;
    const maxAge = category.id === 'weibo' ? 7200000 : 604800000;
    return category.items.length && Date.now() - Date.parse(category.updatedAt) >= maxAge
      ? {...category, items: [], status: 'unavailable', note: '保存的内容已过期，等待来源恢复后再显示。'} : category;
  }
  function current() { return usable(data?.categories.find(category => category.id === active)); }
  function empty(target, message) {
    const li = element('li', 'dn-empty');
    li.append(element('span', 'dn-empty-mark', '↗'), element('p', '', message));
    target.append(li);
  }
  function render() {
    const category = current();
    readerTabs.querySelectorAll('button').forEach(tab => {
      tab.setAttribute('aria-pressed', String(tab.dataset.newsCategory === active));
    });
    readerItems.replaceChildren();
    if (category?.items.length) {
      category.items.forEach((item, i) => {
        const li = element('li', 'dn-story');
        const rank = element('span', 'dn-story-rank', String(i + 1).padStart(2, '0'));
        const story = element('div', 'dn-story-body');
        const link = element('a', 'dn-story-title', item.title);
        link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        const meta = element('p', 'dn-story-meta');
        meta.append(element('span', '', item.source));
        if (item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt))) {
          const time = element('time', '', dateText(item.publishedAt));
          time.dateTime = item.publishedAt; meta.append(time);
        } else if (item.observedAt && !Number.isNaN(Date.parse(item.observedAt))) {
          const observed=element('time','','抓取 '+dateText(item.observedAt));
          observed.dateTime=item.observedAt;meta.append(observed);
        }
        story.append(link, meta); li.append(rank, story, element('span', 'dn-story-arrow', '↗'));
        readerItems.append(li);
      });
    } else {
      const message = pending ? '正在获取新闻…' : '此分类暂时没有可用新闻，请稍后刷新。';
      empty(readerItems, message);
    }
    const updated = category?.updatedAt || data?.generatedAt;
    const isStale = snapshot || networkError || category?.status === 'stale';
    const unavailable = category?.status === 'unavailable';
    const label = snapshot ? '缓存快照' : isStale ? '上次成功更新' : unavailable ? '源暂不可用' : '已更新';
    update.textContent = pending ? '正在检查最新消息…' : updated ? `${label} ${dateText(updated, true)}` : '暂未取得新闻数据';
    const messages = [];
    if (retryAfter) messages.push(`刚刚已检查过新闻，${retryAfter} 秒后自动再次检查。`);
    if (snapshot) messages.push('当前显示已保存的新闻快照，未连接到实时新闻服务。');
    else if (networkError) messages.push('本次更新未成功，保留上次取得的新闻。');
    if (category?.status === 'stale') messages.push('该来源暂时无法更新，以下内容可能不是最新。');
    if (unavailable) messages.push(category.items.length ? '来源暂不可用，以下为已保存内容。' : '该来源暂时无法访问，恢复后会自动更新。');
    if (!data && !pending) messages.push('暂时无法连接新闻服务，请稍后重试。');
    if (category?.note) messages.push(category.note);
    if (category?.items.length && category.items.length < 10) messages.push(`目前取得 ${category.items.length} 条有效消息。`);
    notice.textContent = messages.join(' '); notice.hidden = !messages.length;
    refreshButton.disabled = pending; refreshButton.textContent = pending ? '更新中…' : '↻  刷新';
  }
  async function fetchJSON(url, id) {
    if (!currentRequest(id)) throw new Error('News page is not active');
    const requestController = new AbortController(); controller = requestController;
    const timeout = setTimeout(() => requestController.abort(), 30000);
    try {
      const response = await fetch(url, { cache: 'no-store', signal: requestController.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = normalize(await response.json());
      const seconds = Number(response.headers.get('Retry-After'));
      return { payload, retryAfter: Number.isFinite(seconds) && seconds > 0 ? Math.min(60, Math.ceil(seconds)) : 0 };
    } finally { clearTimeout(timeout); if (controller === requestController) controller = null; }
  }
  async function refresh({force=false}={}) {
    if (pending || !activePage()) return;
    clearTimeout(retryTimer); retryTimer = null; retryAfter = 0;
    pending = true; const id = ++requestId; if (visible()) render();
    try {
      const result = await fetchJSON(`${apiOrigin}/api/desk-news${force?'?refresh=1':''}`, id);
      if (!currentRequest(id)) return;
      const next = result.payload;
      // A failed upstream category must not replace a successfully fetched list with an empty one.
      next.categories = next.categories.map(category => {
        const previous = usable(data?.categories.find(item => item.id === category.id));
        return !category.items.length && category.status !== 'live' && previous?.items.length
          ? { ...previous, status: 'stale' } : category;
      });
      data = next; snapshot = false; networkError = false; retryAfter = result.retryAfter; lastFetched = Date.now();
      if (retryAfter) retryTimer = setTimeout(() => {
        retryTimer = null;
        if (currentRequest(id)) void refresh({force:true});
      }, (retryAfter + 1) * 1000);
    } catch {
      if (!currentRequest(id)) return;
      networkError = true;
      if (!data) {
        try {
          const saved = await fetchJSON('./data/desk-news.json', id);
          if (!currentRequest(id)) return;
          data = saved.payload; snapshot = true;
        } catch { /* The visible reader reports that no source is available. */ }
      }
    } finally { if (id === requestId) { pending = false; if (visible()) render(); } }
  }
  function stop() {
    clearInterval(interval); interval = null;
    clearTimeout(retryTimer); retryTimer = null; retryAfter = 0;
    requestId++; controller?.abort(); controller = null; pending = false;
  }
  function resume() {
    if (!activePage()) return;
    if (visible()) render();
    if (!interval) interval = setInterval(() => {
      const stale = snapshot || networkError || data?.categories.some(category => category.status !== 'live'
        || Date.now() - Date.parse(category.updatedAt) >= (category.id === 'weibo' ? 7200000 : 21600000));
      if (stale && !retryTimer) void refresh();
    }, 60000);
    // Fetch as soon as the website is entered, independently of the news panel.
    void refresh({force:true});
  }
  const panel = panels.bindPanel({ id: 'news', label: '新闻', dialog, trigger: readButton, quad: focusQuad,
    onOpen() {
      opened = true; render();
      // Reuse the page-entry request and its result rather than starting it on click.
      if (!pending && !retryTimer && (!data || snapshot || networkError || Date.now() - lastFetched >= 60000)) void refresh({force:true});
    },
    onClose() { opened = false; },
  });
  readButton.addEventListener('click', panel.open);
  close.addEventListener('click', panel.close);
  refreshButton.addEventListener('click', () => void refresh({force:true}));
  const onVisibility = () => { if (document.hidden) stop(); else resume(); };
  const onPageShow = event => { if (event.persisted) resume(); };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', onPageShow);
  resume();
  return { refresh, open: panel.open, close: panel.close, destroy() {
    panel.destroy(); destroyed = true; stop(); document.removeEventListener('visibilitychange', onVisibility); dialog.remove(); readButton.remove();
    window.removeEventListener('pagehide', stop); window.removeEventListener('pageshow', onPageShow);
  } };
}
