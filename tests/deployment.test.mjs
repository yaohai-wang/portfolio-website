import test from 'node:test';
import assert from 'node:assert/strict';
import {access, mkdtemp, readFile, rm} from 'node:fs/promises';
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

test('publish guard rejects retired desk artwork and stale references', () => {
  for (const file of ['assets/desk-universes/comic.png', 'assets/desk-materials/comic.svg', 'archive/legacy-desk-universes/comic.png', 'legacy-desk-universes-generated/comic.png']) {
    assert.throws(() => assertPublishable(file, Buffer.from('retired')), /Retired desk artwork/);
  }
  assert.throws(() => assertPublishable('old-scene.css', Buffer.from('.window{background:url("./assets/desk-universes/kai-backgrounds/01-watercolor.png")}')), /references retired desk artwork/);
  assert.throws(() => assertPublishable('old-boom.js', Buffer.from('const texture = "./assets/desk-materials/comic.svg";')), /references retired desk artwork/);
  assert.doesNotThrow(() => assertPublishable('desk-universes.html', Buffer.from('<img src="./assets/desk-current/scene.png">')));
});

test('only the five approved original research PDFs are publishable', async () => {
  for (let i = 1; i <= 5; i++) {
    const file = `research-design-assets/paper-${i}.pdf`;
    const original = await readFile(new URL(`../dist/${file}`, import.meta.url));
    assert.doesNotThrow(() => assertPublishable(file, original));
    assert.throws(() => assertPublishable(file, Buffer.concat([original, Buffer.from('changed')])));
    assert.throws(() => assertPublishable(`references/paper-${i}.pdf`, original));
  }
  assert.throws(() => assertPublishable('research-design-assets/paper-6.pdf', Buffer.from('%PDF-1.7')));
  assert.throws(() => assertPublishable('resume.pdf', Buffer.from('%PDF-1.7')));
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
    await assert.rejects(access(path.join(output, 'assets/desk-universes')), {code: 'ENOENT'});
    await assert.rejects(access(path.join(output, 'assets/desk-materials')), {code: 'ENOENT'});
    await assert.rejects(access(path.join(output, 'archive')), {code: 'ENOENT'});
    const windowArt = 'assets/desk-current/watercolor-window-original.png';
    assert.deepEqual(await readFile(path.join(output, windowArt)), await readFile(new URL(`../dist/${windowArt}`, import.meta.url)));
  } finally { await rm(base, {recursive: true, force: true}); }
});
