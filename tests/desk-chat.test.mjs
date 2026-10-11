import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildChatContext, consumeChatStream, createChatEventParser, CHAT_INPUT_LIMIT, CHAT_REPLY_LIMIT } from '../dist/desk-chat.js';
import { getPresetAnswer, CHAT_CONTACT } from '../dist/desk-chat-content.js';
import { CONTENT } from '../dist/content.js';

function streamed(parts, headers = { 'content-type': 'text/event-stream' }) {
  return new Response(new ReadableStream({ start(controller) { parts.forEach(part => controller.enqueue(typeof part === 'string' ? new TextEncoder().encode(part) : part)); controller.close(); } }), { headers });
}
const event = value => `data: ${JSON.stringify(value)}\n\n`;

test('chat SSE handles CRLF split between chunks, comments, and multiline JSON data', () => {
  const received = [], parser = createChatEventParser(value => received.push(value));
  parser.push(': heartbeat\r\n\r');
  parser.push('\ndata: {"type":"delta",\r\ndata: "text":"你好"}\r\n\r');
  parser.push('\ndata: {"type":"done"}\n\n'); parser.finish();
  assert.deepEqual(received, [{ type: 'delta', text: '你好' }, { type: 'done' }]);
});

test('stream preserves UTF-8 split in the middle of a character and requires done', async () => {
  const bytes = new TextEncoder().encode(event({ type: 'delta', text: '你好 <img src=x onerror=alert(1)>' }) + event({ type: 'done' }));
  const chunks = Array.from(bytes, byte => Uint8Array.of(byte));
  const deltas = [];
  const result = await consumeChatStream(streamed(chunks), { onDelta: (_, text) => deltas.push(text) });
  assert.equal(result, '你好 <img src=x onerror=alert(1)>');
  assert.equal(deltas.at(-1), result);
  await assert.rejects(consumeChatStream(streamed([event({ type: 'delta', text: 'partial' })])), /Incomplete/);
  await assert.rejects(consumeChatStream(streamed([event({ type: 'done' })])), /Incomplete/);
});

test('stream rejects server errors, invalid event formats, excessive content and wrong response types', async () => {
  await assert.rejects(consumeChatStream(streamed([event({ type: 'error', message: 'private upstream details' })])), error => !error.message.includes('private') && /failed/.test(error.message));
  await assert.rejects(consumeChatStream(streamed([event({ type: 'delta', text: 5 })])), /Invalid/);
  await assert.rejects(consumeChatStream(streamed([event({ type: 'unknown' })])), /Invalid/);
  await assert.rejects(consumeChatStream(streamed([event({ type: 'delta', text: 'a'.repeat(CHAT_REPLY_LIMIT + 1) })])), /too large/);
  await assert.rejects(consumeChatStream(streamed(['data: ' + 'a'.repeat(65537)])), /too large/);
  await assert.rejects(consumeChatStream(streamed(['<html>offline</html>'], { 'content-type': 'text/html' })), /unavailable/);
});

test('stream abort cancels a pending reader without waiting for another token', async () => {
  let cancelled = false;
  const controller = new AbortController();
  const response = new Response(new ReadableStream({ cancel() { cancelled = true; } }), { headers: { 'content-type': 'text/event-stream' } });
  const result = consumeChatStream(response, { signal: controller.signal });
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(cancelled, true);
});

test('context omits local presets, cancelled and partial model replies, and caps recent turns', () => {
  const user = content => ({ role: 'user', content, complete: true, kind: 'user' });
  const reply = (content, kind = 'ai', complete = true) => ({ role: 'assistant', content, complete, kind });
  const history = [user('question'), reply('local answer', 'preset'), user('next'), reply('unfinished', 'ai', false), reply('cancelled', 'cancelled', false), reply('verified model answer')];
  assert.deepEqual(buildChatContext(history), [{ role: 'user', content: 'question' }, { role: 'user', content: 'next' }, { role: 'assistant', content: 'verified model answer' }]);
  const many = Array.from({ length: 10 }, (_, i) => [user(`question ${i}`), reply(`answer ${i}`)]).flat();
  assert.equal(buildChatContext(many).length, 12);
  assert.equal(buildChatContext(many)[0].content, 'question 4');
  assert.equal(buildChatContext([...many, user('latest')])[0].role, 'user');
  assert.equal(CHAT_INPUT_LIMIT, 800);
});

test('presets reuse supported project facts and retain development status', () => {
  assert.ok(getPresetAnswer('你在华为做什么').includes(CONTENT['zh-CN']['huawei-ai-support'].summary));
  assert.ok(getPresetAnswer('聊聊理想之家').includes(CONTENT['zh-CN']['dream-home'].summary));
  assert.ok(getPresetAnswer('饮食健康项目').includes(CONTENT['zh-CN']['nutrition-agent'].summary));
  assert.match(getPresetAnswer('饮食健康项目'), /开发/);
  assert.match(getPresetAnswer('为什么从建筑转行到 AI'), /公开资料没有完整说明/);
  assert.match(getPresetAnswer('个人兴趣'), /勒克莱尔/);
  assert.ok(getPresetAnswer('怎么联系你').includes(CHAT_CONTACT.email));
  assert.match(getPresetAnswer('你的银行卡密码'), /没有对应的预设回答/);
});
