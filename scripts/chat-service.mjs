import { createChatSystemPrompt } from './chat-profile.mjs';

export const CHAT_PATH = '/api/desk-chat';
export const CHAT_LIMITS = Object.freeze({
  bodyBytes: 32768, messages: 12, messageCharacters: 2000,
  totalCharacters: 12000, outputCharacters: 16000, upstreamFrameBytes: 65536,
});
const encoder = new TextEncoder();
const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

// Process-local protection, not durable billing enforcement. Every server restart
// resets these counters; multiple processes do not share them. The daily bucket
// uses UTC. Configure provider-side budget caps for a durable spending ceiling.
export function createChatState() {
  return { active: 0, minute: -1, minuteCount: 0, day: '', dayCount: 0, clients: new Map() };
}
const processState = createChatState();

class ChatError extends Error {
  constructor(code, status = 502, message = 'The AI service is temporarily unavailable.', retryAfter) {
    super(message); this.code = code; this.status = status; this.retryAfter = retryAfter;
  }
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...jsonHeaders, ...headers } });
}
function fail(error) {
  const known = error instanceof ChatError ? error : new ChatError('upstream_failed');
  return json({ error: known.code, message: known.message }, known.status, known.retryAfter ? { 'Retry-After': String(known.retryAfter) } : {});
}
function integer(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}
function limits(env) {
  return {
    concurrent: integer(env.CHAT_MAX_CONCURRENT, 3, 1, 20),
    minute: integer(env.CHAT_REQUESTS_PER_MINUTE, 30, 1, 600),
    clientMinute: integer(env.CHAT_CLIENT_REQUESTS_PER_MINUTE, 6, 1, 60),
    daily: integer(env.CHAT_REQUESTS_PER_DAY, 200, 1, 100000),
    timeout: integer(env.CHAT_TIMEOUT_MS, 45000, 100, 120000),
  };
}
function providerConfig(env) {
  if (env.AI && typeof env.AI.run === 'function') {
    const model = String(env.WORKERS_AI_MODEL || env.CHAT_WORKERS_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    return { provider: 'cloudflare', model, configured: model.length <= 200 };
  }
  const key = typeof env.CHAT_API_KEY === 'string' ? env.CHAT_API_KEY.trim() : '';
  const model = typeof env.CHAT_MODEL === 'string' ? env.CHAT_MODEL.trim() : '';
  try {
    const base = new URL(String(env.CHAT_API_BASE || ''));
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || !key || !model || model.length > 200) return { configured: false };
    base.pathname = `${base.pathname.replace(/\/+$/, '')}/chat/completions`;
    return { configured: true, provider: 'openai-compatible', model, key, endpoint: base.href };
  } catch { return { configured: false }; }
}
function checkOrigin(request, allowedOrigins) {
  const origin = request.headers.get('Origin');
  // Cross-origin browser calls require the server's explicit exact allowlist.
  // Origin checks are not authentication; server callers can omit/spoof them,
  // so enforce request limits separately.
  const allowed = Array.isArray(allowedOrigins) && allowedOrigins.includes(origin);
  if (origin && origin !== new URL(request.url).origin && !allowed) throw new ChatError('forbidden_origin', 403, 'This chat accepts requests from its own website only.');
}
function acquire(state, env, clientId, time) {
  const config = limits(env);
  const minute = Math.floor(time / 60000);
  const day = new Date(time).toISOString().slice(0, 10);
  if (state.minute !== minute) { state.minute = minute; state.minuteCount = 0; state.clients.clear(); }
  if (state.day !== day) { state.day = day; state.dayCount = 0; }
  const retry = Math.max(1, Math.ceil((60000 - time % 60000) / 1000));
  if (state.dayCount >= config.daily) throw new ChatError('daily_limit', 429, 'The chat has reached its daily request limit. Please try again tomorrow.', Math.max(1, Math.ceil((86400000 - time % 86400000) / 1000)));
  const identity = String(clientId || 'anonymous').slice(0, 256);
  const clientCount = state.clients.get(identity) || 0;
  if (state.minuteCount >= config.minute || clientCount >= config.clientMinute || (!state.clients.has(identity) && state.clients.size >= 5000)) throw new ChatError('rate_limited', 429, 'Too many messages. Please wait a moment.', retry);
  if (state.active >= config.concurrent) throw new ChatError('busy', 429, 'The AI is answering other visitors. Please try again shortly.', 5);
  state.active++; state.minuteCount++; state.dayCount++; state.clients.set(identity, clientCount + 1);
  let released = false;
  return () => { if (!released) { released = true; state.active--; } };
}
function abortError(signal) {
  return signal.reason instanceof ChatError ? signal.reason : new ChatError('cancelled', 499, 'The request was cancelled.');
}
function abortable(promise, signal) {
  if (signal.aborted) return Promise.reject(abortError(signal));
  return new Promise((resolve, reject) => {
    const onAbort = () => { cleanup(); reject(abortError(signal)); };
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(promise).then((value) => { cleanup(); resolve(value); }, (error) => { cleanup(); reject(error); });
  });
}
async function readPayload(request, signal) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) throw new ChatError('unsupported_type', 415, 'Send a JSON message.');
  const advertised = request.headers.get('Content-Length');
  if (advertised && (!/^\d+$/.test(advertised) || Number(advertised) > CHAT_LIMITS.bodyBytes)) throw new ChatError('body_too_large', 413, 'The message is too large.');
  if (!request.body) throw new ChatError('invalid_json', 400, 'A JSON message is required.');
  const reader = request.body.getReader();
  let bytes = 0, text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let finished = false;
  try {
    while (true) {
      const { value, done } = await abortable(reader.read(), signal);
      if (done) { finished = true; break; }
      bytes += value.byteLength;
      if (bytes > CHAT_LIMITS.bodyBytes) throw new ChatError('body_too_large', 413, 'The message is too large.');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    try { return JSON.parse(text); } catch { throw new ChatError('invalid_json', 400, 'The message is not valid JSON.'); }
  } catch (error) {
    if (error instanceof ChatError) throw error;
    throw new ChatError('invalid_json', 400, 'The message is not valid JSON.');
  } finally {
    if (!finished) reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
function messagesFrom(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.messages) || payload.messages.length === 0) throw new ChatError('invalid_messages', 400, 'At least one user message is required.');
  // Reject client-supplied system/tool roles rather than letting them enter the
  // prompt. Provider, model and URL fields are never read from the payload.
  if (payload.messages.some((m) => !m || typeof m !== 'object' || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content.trim())) throw new ChatError('invalid_messages', 400, 'Messages must contain user or assistant text.');
  const recent = payload.messages.slice(-CHAT_LIMITS.messages).map(({ role, content }) => ({ role, content: Array.from(content.trim()).slice(0, CHAT_LIMITS.messageCharacters).join('') }));
  if (recent.at(-1).role !== 'user') throw new ChatError('invalid_messages', 400, 'The last message must be from the visitor.');
  let budget = CHAT_LIMITS.totalCharacters;
  const history = [];
  for (let index = recent.length - 1; index >= 0 && budget > 0; index--) {
    const characters = Array.from(recent[index].content);
    const content = characters.slice(0, budget).join('');
    budget -= Math.min(characters.length, budget);
    history.unshift({ role: recent[index].role, content });
  }
  const language = ['zh-CN', 'en', 'ja'].includes(payload.language) ? payload.language : 'zh-CN';
  return [{ role: 'system', content: createChatSystemPrompt(language) }, ...history];
}
async function openUpstream(config, env, fetchImpl, messages, signal) {
  const parameters = { messages, stream: true, max_tokens: 512, temperature: 0.5 };
  if (config.provider === 'cloudflare') {
    const stream = await abortable(env.AI.run(config.model, parameters, { signal }), signal);
    if (!stream || typeof stream.getReader !== 'function') throw new ChatError('invalid_upstream');
    return stream;
  }
  const response = await abortable(fetchImpl(config.endpoint, {
    method: 'POST', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${config.key}` },
    body: JSON.stringify({ ...parameters, model: config.model }),
  }), signal);
  if (!response.ok || !response.body) {
    response.body?.cancel().catch(() => {});
    throw new ChatError(response.status === 429 ? 'provider_busy' : 'upstream_failed', 502, 'The AI provider is temporarily unavailable. Please try again later.');
  }
  if (!/^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('Content-Type') || '')) {
    response.body.cancel().catch(() => {});
    throw new ChatError('invalid_upstream', 502, 'The AI provider did not return a text stream.');
  }
  return response.body;
}

// This service owns no persistent conversations and logs no prompts or secrets.
// clientId must come from a trusted transport (e.g. socket.remoteAddress), never
// an arbitrary browser-supplied X-Forwarded-For header.
export async function handleChatRequest(request, { env = globalThis.process?.env || {}, fetchImpl = globalThis.fetch, clientId = 'anonymous', state = processState, now = Date.now, allowedOrigins = [] } = {}) {
  const url = new URL(request.url);
  if (![CHAT_PATH, `${CHAT_PATH}/status`].includes(url.pathname)) return json({ error: 'not_found' }, 404);
  const config = providerConfig(env);
  if (request.method === 'GET') return json({ configured: config.configured, provider: config.configured ? config.provider : null, model: config.configured ? config.model : null });
  if (request.method !== 'POST' || url.pathname !== CHAT_PATH) return json({ error: 'method_not_allowed' }, 405, { Allow: url.pathname.endsWith('/status') ? 'GET' : 'GET, POST' });
  let release = () => {}, reader, completed = false, timer;
  const controller = new AbortController();
  const signal = controller.signal;
  const onDisconnect = () => controller.abort(new ChatError('cancelled', 499, 'The request was cancelled.'));
  request.signal.addEventListener('abort', onDisconnect, { once: true });
  if (request.signal.aborted) onDisconnect();
  const cleanup = () => {
    if (completed) return;
    completed = true;
    clearTimeout(timer);
    request.signal.removeEventListener('abort', onDisconnect);
    if (reader) { reader.cancel().catch(() => {}); }
    release();
  };
  try {
    checkOrigin(request, allowedOrigins);
    if (!config.configured) throw new ChatError('not_configured', 503, 'AI chat is not connected yet. Please use the portfolio or contact section.');
    if (signal.aborted) throw abortError(signal);
    release = acquire(state, env, clientId, now());
    timer = setTimeout(() => controller.abort(new ChatError('timeout', 504, 'The AI response timed out. Please try again.')), limits(env).timeout);
    const payload = await readPayload(request, signal);
    const messages = messagesFrom(payload);
    const upstream = await openUpstream(config, env, fetchImpl, messages, signal);
    reader = upstream.getReader();
    const decoder = new TextDecoder();
    let buffer = '', terminal = false, received = false, outputLength = 0;
    const stream = new ReadableStream({
      start(out) {
        const send = (event) => out.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        const finish = () => {
          if (!received) throw new ChatError('empty_response', 502, 'The AI returned no answer. Please try again.');
          terminal = true; send({ type: 'done' });
        };
        const parseFrame = (frame) => {
          const data = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).replace(/^ /, '')).join('\n');
          if (!data) return;
          if (data === '[DONE]') { finish(); return; }
          let parsed;
          try { parsed = JSON.parse(data); } catch { throw new ChatError('invalid_upstream', 502, 'The AI response was interrupted. Please try again.'); }
          if (parsed.error) throw new ChatError('upstream_failed');
          const choice = parsed.choices?.[0];
          const value = parsed.response ?? choice?.delta?.content;
          const text = typeof value === 'number' ? String(value) : value;
          if (typeof text === 'string' && text) {
            outputLength += text.length;
            if (outputLength > CHAT_LIMITS.outputCharacters) throw new ChatError('output_limit', 502, 'The AI response exceeded its size limit.');
            received = true; send({ type: 'delta', text });
          }
          if (choice?.finish_reason) {
            if (choice.finish_reason !== 'stop') throw new ChatError('incomplete_response', 502, 'The AI answer was incomplete. Please ask a shorter question.');
            finish();
          }
        };
        const pump = async () => {
          try {
            while (!terminal) {
              const { value, done } = await abortable(reader.read(), signal);
              buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
              // CRLF may straddle chunks: normalize only once a complete frame exists.
              let delimiter;
              while (!terminal && (delimiter = /\r?\n\r?\n/.exec(buffer))) {
                const frame = buffer.slice(0, delimiter.index).replace(/\r\n/g, '\n');
                if (encoder.encode(frame).byteLength > CHAT_LIMITS.upstreamFrameBytes) throw new ChatError('invalid_upstream');
                buffer = buffer.slice(delimiter.index + delimiter[0].length);
                parseFrame(frame);
              }
              if (encoder.encode(buffer).byteLength > CHAT_LIMITS.upstreamFrameBytes) throw new ChatError('invalid_upstream');
              if (done && !terminal) {
                if (buffer.trim()) parseFrame(buffer.replace(/\r\n/g, '\n'));
                if (!terminal) throw new ChatError('incomplete_response', 502, 'The AI connection ended before the answer completed. Please try again.');
              }
            }
          } catch (error) {
            const known = signal.aborted ? abortError(signal) : error instanceof ChatError ? error : new ChatError('upstream_failed');
            if (!completed) { try { send({ type: 'error', code: known.code, message: known.message }); } catch {} }
          } finally {
            cleanup();
            try { out.close(); } catch {}
          }
        };
        pump();
      },
      cancel() { controller.abort(new ChatError('cancelled', 499, 'The request was cancelled.')); cleanup(); },
    });
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Content-Type-Options': 'nosniff', 'X-Accel-Buffering': 'no' } });
  } catch (error) {
    cleanup();
    return fail(signal.aborted ? abortError(signal) : error);
  }
}
