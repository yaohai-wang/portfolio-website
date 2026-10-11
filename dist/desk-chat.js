import { CHAT_SUGGESTIONS, getPresetAnswer } from './desk-chat-content.js';
import { CHAT_API_BASE } from './desk-chat-config.js';

export const CHAT_INPUT_LIMIT = 800;
export const CHAT_REPLY_LIMIT = 24000;

/** Only user messages and completed model replies may reach the next request. */
export function buildChatContext(messages, limit = 12) {
  const context = messages.filter(message =>
    message.complete && typeof message.content === 'string' && message.content.trim() &&
    (message.role === 'user' || (message.role === 'assistant' && message.kind === 'ai'))
  ).map(({role, content}) => ({role, content})).slice(-limit);
  while (context.length && context[0].role !== 'user') context.shift();
  return context;
}

/** Stateful SSE parsing tolerates transport chunks within CRLF and UTF-8 text. */
export function createChatEventParser(onEvent) {
  let buffer = '';
  function dispatch(block) {
    const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n');
    if (!data) return;
    const event = JSON.parse(data);
    if (!event || !['delta', 'done', 'error'].includes(event.type)) throw new Error('Invalid chat event');
    if (event.type === 'delta' && typeof event.text !== 'string') throw new Error('Invalid chat text');
    onEvent(event);
  }
  return {
    push(chunk) {
      buffer += chunk;
      let match;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        if (match.index > 65536) throw new Error('Chat event too large');
        dispatch(buffer.slice(0, match.index));
        buffer = buffer.slice(match.index + match[0].length);
      }
      if (buffer.length > 65536) throw new Error('Chat event too large');
    },
    finish() { if (buffer.trim()) dispatch(buffer); buffer = ''; },
  };
}

export async function consumeChatStream(response, { onDelta, signal } = {}) {
  if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw new Error('Chat unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let done = false, text = '';
  const parser = createChatEventParser(event => {
    if (done) return;
    if (event.type === 'error') throw new Error('Chat response failed');
    if (event.type === 'done') { done = true; return; }
    text += event.text;
    if (text.length > CHAT_REPLY_LIMIT) throw new Error('Chat reply too large');
    onDelta?.(event.text, text);
  });
  const abort = () => { reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    while (!done) {
      const result = await reader.read();
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (result.done) { parser.push(decoder.decode()); parser.finish(); break; }
      parser.push(decoder.decode(result.value, { stream: true }));
    }
    if (!done || !text.trim()) throw new Error('Incomplete chat response');
    return text;
  } finally {
    signal?.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function button(className, text, label) {
  const element = node('button', className, text);
  element.type = 'button';
  if (label) element.setAttribute('aria-label', label);
  return element;
}

/** The scene projects mount onto its 756 × 419 main monitor artwork. */
export function initDeskChat({ mount, panels, focusQuad }) {
  if (!mount) throw new Error('A chat screen mount is required');
  if (!panels?.bindPanel) throw new Error('The shared desk panel controller is required');
  let messages = [], active = null, sequence = 0, destroyed = false, composing = false;
  let statusController = null;
  const trigger = button('dc-screen-trigger', undefined, '和 Kai 的 AI 分身聊聊');
  trigger.setAttribute('aria-haspopup', 'dialog');
  mount.append(trigger);

  const dialog = node('dialog', 'dc-dialog');
  dialog.id = 'desk-chat-dialog';
  dialog.setAttribute('aria-labelledby', 'desk-chat-title');
  dialog.setAttribute('aria-describedby', 'desk-chat-description');
  trigger.setAttribute('aria-controls', dialog.id);
  const sheet = node('div', 'dc-sheet');
  const header = node('header', 'dc-header');
  const brand = node('div', 'dc-brand');
  brand.append(node('p', 'dc-eyebrow', 'A LITTLE CONVERSATION'));
  const titleRow = node('div', 'dc-title-row');
  const title = node('h2', 'dc-title', 'Kai.'); title.id = 'desk-chat-title';
  titleRow.append(title, node('span', 'dc-identity', 'AI 分身'));
  const description = node('p', 'dc-description', '换一种方式，认识我。'); description.id = 'desk-chat-description';
  brand.append(titleRow, description);
  const headerActions = node('div', 'dc-header-actions');
  const clearButton = button('dc-clear', '清空', '清空当前对话');
  const closeButton = button('dc-close', '×', '关闭对话');
  headerActions.append(clearButton, closeButton); header.append(brand, headerActions);

  const statusBar = node('div', 'dc-status-bar');
  const connection = node('span', 'dc-connection', '正在连接…');
  connection.dataset.state = 'checking';
  statusBar.append(connection, node('span', 'dc-status-note', '建筑 / AI 产品 / 日常'));
  const conversation = node('div', 'dc-conversation');
  conversation.setAttribute('aria-label', '与 Kai 的对话');
  conversation.tabIndex = 0;
  // Announce complete turns through a separate region, never every streamed token.
  const live = node('p', 'dc-sr-only'); live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true');
  const welcome = node('section', 'dc-welcome');
  welcome.append(node('span', 'dc-welcome-mark', '你好，'), node('p', 'dc-welcome-text', '我是 Kai 的 AI 分身。\n从建筑、AI 产品，到旅行和一顿好饭，\n欢迎聊聊你想了解的事。'));
  const suggestions = node('div', 'dc-suggestions');
  suggestions.setAttribute('aria-label', '从一个问题开始');
  CHAT_SUGGESTIONS.forEach(question => {
    const suggestion = button('dc-suggestion', question);
    suggestion.append(node('span', 'dc-suggestion-arrow', '↗'));
    suggestion.addEventListener('click', () => { if (!active) { input.value = question; updateInput(); submit(); } });
    suggestions.append(suggestion);
  });
  const transcript = node('ol', 'dc-transcript');
  conversation.append(welcome, suggestions, transcript);

  const composer = node('form', 'dc-composer');
  const inputLabel = node('label', 'dc-sr-only', '想问 Kai 什么？'); inputLabel.htmlFor = 'desk-chat-input';
  const inputRow = node('div', 'dc-input-row');
  const input = node('textarea', 'dc-input');
  input.id = 'desk-chat-input'; input.rows = 1; input.maxLength = CHAT_INPUT_LIMIT;
  input.placeholder = '想问我什么？'; input.enterKeyHint = 'send';
  const sendButton = button('dc-send', '发送 ↗'); sendButton.type = 'submit'; sendButton.disabled = true;
  const stopButton = button('dc-stop', '停止', '停止生成回答'); stopButton.hidden = true;
  inputRow.append(input, sendButton, stopButton);
  const composerMeta = node('div', 'dc-composer-meta');
  const hint = node('span', 'dc-input-hint', 'Enter 发送 · Shift + Enter 换行');
  const count = node('span', 'dc-count', `0 / ${CHAT_INPUT_LIMIT}`); count.id = 'desk-chat-count';
  input.setAttribute('aria-describedby', count.id);
  composerMeta.append(hint, count);
  composer.append(inputLabel, inputRow, composerMeta, node('p', 'dc-disclaimer', 'AI 回答基于 Kai 的公开资料；连接不可用时会标注预设回答。具体信息请与本人确认。'));
  sheet.append(header, statusBar, conversation, composer, live); dialog.append(sheet); document.body.append(dialog);

  function setStyle(style) { if (style) dialog.dataset.style = style; }
  function setConnection(state) {
    connection.dataset.state = state;
    connection.textContent = state === 'ready' ? 'AI 对话' : state === 'preset' ? '预设问答' : '正在连接…';
  }
  function announce(text) { live.textContent = text; }
  function scrollToEnd(force = false) {
    if (force || conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 100) conversation.scrollTop = conversation.scrollHeight;
  }
  function updateInput() {
    count.textContent = `${input.value.length} / ${CHAT_INPUT_LIMIT}`;
    sendButton.disabled = Boolean(active) || !input.value.trim() || input.value.length > CHAT_INPUT_LIMIT;
    input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 132)}px`;
  }
  function setBusy(busy) {
    sendButton.hidden = busy; stopButton.hidden = !busy;
    suggestions.querySelectorAll('button').forEach(item => { item.disabled = busy; });
    dialog.dataset.busy = String(busy); updateInput();
  }
  function addMessage(message) {
    messages.push(message);
    const item = node('li', `dc-message dc-message-${message.role}`);
    const byline = node('p', 'dc-message-byline', message.role === 'user' ? '你' : 'Kai · AI 分身');
    const bubble = node('div', 'dc-message-bubble');
    const content = node('p', 'dc-message-content', message.content || '正在想一想…');
    const note = node('p', 'dc-message-note'); note.hidden = true;
    bubble.append(content, note); item.append(byline, bubble); transcript.append(item);
    message.nodes = { item, byline, content, note };
    welcome.hidden = true; suggestions.hidden = true; scrollToEnd(true);
    return message;
  }
  function finishPreset(reply, question) {
    reply.content = getPresetAnswer(question); reply.kind = 'preset'; reply.complete = true;
    reply.nodes.item.dataset.kind = 'preset';
    reply.nodes.byline.textContent = 'Kai · 预设回答';
    reply.nodes.content.textContent = reply.content;
    reply.nodes.note.hidden = false;
    reply.nodes.note.textContent = 'AI 暂时无法连接，以下为预设回答。';
    // The disclosure precedes the content in both reading and visual order.
    reply.nodes.content.before(reply.nodes.note);
    setConnection('preset'); announce(`AI 暂时无法连接，以下为预设回答。${reply.content}`); scrollToEnd();
  }
  function cancelActive(reason = '已停止生成') {
    if (!active) return;
    const current = active; active = null; sequence++;
    current.controller.abort();
    clearTimeout(current.timeout);
    current.reply.kind = 'cancelled'; current.reply.complete = false;
    current.reply.nodes.note.textContent = `${reason}，此回答未完成。`;
    current.reply.nodes.note.hidden = false;
    if (!current.reply.content) current.reply.nodes.content.textContent = '回答已停止。';
    announce(reason); setBusy(false);
  }
  async function checkConnection() {
    statusController?.abort();
    const controller = new AbortController(); statusController = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(`${CHAT_API_BASE}/api/desk-chat/status`, { signal: controller.signal, cache: 'no-store' });
      const status = response.ok ? await response.json() : null;
      if (!destroyed && statusController === controller && !active) setConnection(status?.configured === true ? 'ready' : 'preset');
    } catch {
      if (!destroyed && statusController === controller && !active) setConnection('preset');
    } finally { clearTimeout(timeout); if (statusController === controller) statusController = null; }
  }
  async function submit() {
    const question = input.value.trim();
    if (active || destroyed || !question || question.length > CHAT_INPUT_LIMIT) return;
    statusController?.abort(); statusController = null;
    input.value = '';
    addMessage({ role: 'user', content: question, kind: 'user', complete: true });
    const reply = addMessage({ role: 'assistant', content: '', kind: 'ai', complete: false });
    const controller = new AbortController(), id = ++sequence;
    const current = { id, controller, reply, timeout: setTimeout(() => controller.abort(), 90000) };
    active = current; setBusy(true); announce('Kai 的 AI 分身正在生成回答。');
    const isCurrent = () => !destroyed && active?.id === id;
    try {
      // A fresh check permits a server configured after page load to recover immediately.
      const statusResponse = await fetch(`${CHAT_API_BASE}/api/desk-chat/status`, { signal: controller.signal, cache: 'no-store' });
      if (!isCurrent()) return;
      const status = statusResponse.ok ? await statusResponse.json() : null;
      if (!isCurrent()) return;
      if (status?.configured === false) throw new Error('Chat not available');
      const response = await fetch(`${CHAT_API_BASE}/api/desk-chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ messages: buildChatContext(messages) }), signal: controller.signal,
      });
      if (!isCurrent()) return;
      setConnection('ready');
      const text = await consumeChatStream(response, { signal: controller.signal, onDelta: (_, text) => {
        if (!isCurrent()) return;
        const nearEnd = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 100;
        reply.content = text; reply.nodes.content.textContent = text;
        if (nearEnd) scrollToEnd(true);
      } });
      if (!isCurrent()) return;
      reply.content = text; reply.complete = true;
      announce(`Kai 回答：${text}`);
    } catch {
      if (isCurrent()) finishPreset(reply, question);
    } finally {
      clearTimeout(current.timeout);
      if (isCurrent()) { active = null; setBusy(false); if (dialog.open) input.focus({ preventScroll: true }); }
    }
  }
  const panel = panels.bindPanel({
    id: 'chat', label: '聊聊', dialog, trigger, quad: focusQuad,
    onOpen() {
      setStyle(mount.closest('[data-style]')?.dataset.style);
      updateInput();
      if (messages.length) scrollToEnd(true); else conversation.scrollTop = 0;
      checkConnection();
    },
    onClose() {
      cancelActive(); statusController?.abort(); statusController = null;
    },
  });
  trigger.addEventListener('click', panel.open);
  closeButton.addEventListener('click', panel.close);
  stopButton.addEventListener('click', () => { cancelActive(); input.focus({ preventScroll: true }); });
  clearButton.addEventListener('click', () => {
    cancelActive(); messages = []; transcript.replaceChildren(); welcome.hidden = false; suggestions.hidden = false;
    input.value = ''; updateInput(); announce('对话已清空。'); input.focus({ preventScroll: true });
  });
  composer.addEventListener('submit', event => { event.preventDefault(); submit(); });
  input.addEventListener('input', updateInput);
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; updateInput(); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !composing && event.keyCode !== 229) {
      event.preventDefault(); submit();
    }
  });
  return {
    open: panel.open, close: panel.close, setStyle,
    destroy() {
      panel.close(); destroyed = true; cancelActive(); statusController?.abort(); panel.destroy?.();
      trigger.removeEventListener('click', panel.open); dialog.remove(); trigger.remove();
    },
  };
}
