import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {resolveDeployment, assertPublishable, buildPages} from '../scripts/build-pages.mjs';

test('only main selects production; preview cannot override its API environment', () => {
  assert.equal(resolveDeployment({CF_PAGES_BRANCH: 'main'}).environment, 'production');
  for (const branch of ['dev', 'feature/new-scene', 'main-copy']) {
    const preview = resolveDeployment({CF_PAGES_BRANCH: branch});
    assert.equal(preview.environment, 'preview');
    assert.notEqual(preview.apiOrigin, resolveDeployment({CF_PAGES_BRANCH: 'main'}).apiOrigin);
    assert.throws(() => resolveDeployment({CF_PAGES_BRANCH: branch, DEPLOY_ENV: 'production'}));
  }
  assert.equal(resolveDeployment({}).environment, 'preview');
});

test('publish guard rejects environment files, private keys and oversized assets', () => {
  assert.throws(() => assertPublishable('.env.production', Buffer.from('private')));
  assert.throws(() => assertPublishable('scripts/server.js', Buffer.from('private')));
  assert.throws(() => assertPublishable('client.js', Buffer.from('-----BEGIN PRIVATE KEY-----')));
  assert.throws(() => assertPublishable('large.png', Buffer.alloc(25 * 1024 * 1024 + 1)));
  assert.doesNotThrow(() => assertPublishable('desk-chat-config.js', Buffer.from('export const CHAT_API_BASE="https://api.example.com";')));
});

test('Pages package opens the desk, retains the character page and changes only public config', async () => {
  const base = await mkdtemp(path.join(tmpdir(), 'portfolio-pages-test-'));
  try {
    const output = path.join(base, 'site');
    const homeBefore = await readFile(new URL('../dist/index.html', import.meta.url));
    await buildPages({output, env: {CF_PAGES_BRANCH: 'dev'}, check: false});
    assert.deepEqual(await readFile(path.join(output, 'index.html')), await readFile(new URL('../dist/desk-universes.html', import.meta.url)));
    assert.deepEqual(await readFile(path.join(output, 'profile.html')), homeBefore);
    assert.deepEqual(await readFile(new URL('../dist/index.html', import.meta.url)), homeBefore);
    assert.match(await readFile(path.join(output, 'character-study.html'), 'utf8'), /\.\/profile\.html/);
    assert.match(await readFile(path.join(output, 'desk-chat-config.js'), 'utf8'), /kai-portfolio-api-dev\./);
    assert.match(await readFile(path.join(output, '_headers'), 'utf8'), /X-Robots-Tag: noindex, nofollow/);
    assert.ok(await readFile(path.join(output, '404.html')));
  } finally { await rm(base, {recursive: true, force: true}); }
});
