/** Bounded UTF-8 upstream reads shared by Node and Cloudflare Workers. */
export async function fetchBoundedText(url, {
  fetcher = fetch, timeoutMs = 8000, maxBytes = 2 * 1024 * 1024, headers = {}, label = '数据源',
} = {}) {
  const controller = new AbortController();
  let reader, timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error(`${label}请求超时`)); }, Math.min(8000, timeoutMs));
  });
  try {
    const response = await Promise.race([fetcher(url, { signal: controller.signal, headers }), timeout]);
    reader = response.body?.getReader();
    if (!response.ok) throw new Error(`${label} HTTP ${response.status}`);
    if (Number(response.headers.get('content-length')) > maxBytes) throw new Error(`${label}内容超出大小限制`);
    if (!reader) throw new Error(`${label}返回空内容`);
    const decoder = new TextDecoder();
    let bytes = 0, text = '';
    while (true) {
      const { done, value } = await Promise.race([reader.read(), timeout]);
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error(`${label}内容超出大小限制`);
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    clearTimeout(timer);
    if (reader) { reader.cancel().catch(() => {}); reader.releaseLock(); }
  }
}
