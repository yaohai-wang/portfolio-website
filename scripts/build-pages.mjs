// Build a separate publish directory. Never rewrite the original artwork or pages.
import {cp, mkdir, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {runChecks} from './check.mjs';
import {isApprovedResearchPdf} from './research-publications.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SOURCE = path.join(ROOT, 'dist');
const OUTPUT = path.join(ROOT, '.cloudflare/site');
const SETTINGS = JSON.parse(await readFile(new URL('../deployment/environments.json', import.meta.url), 'utf8'));

export function resolveDeployment(env = process.env) {
  const branch = env.CF_PAGES_BRANCH || env.DEPLOY_BRANCH;
  const environment = branch ? (branch === 'main' ? 'production' : 'preview') : (env.DEPLOY_ENV || 'preview');
  if (!Object.hasOwn(SETTINGS, environment)) throw new Error('DEPLOY_ENV must be production or preview');
  // A non-main branch must never select the production API, even with an env override.
  if (branch && env.DEPLOY_ENV && env.DEPLOY_ENV !== environment) throw new Error('Deployment environment conflicts with the Git branch');
  const apiOrigin = SETTINGS[environment].apiOrigin;
  const url = new URL(apiOrigin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Invalid public API origin');
  if (SETTINGS.production.apiOrigin === SETTINGS.preview.apiOrigin) throw new Error('Production and preview must use different APIs');
  return {environment, apiOrigin};
}

export function assertPublishable(relative, bytes) {
  const publicPath = relative.replaceAll('\\', '/');
  if (/^assets\/(?:desk-universes|desk-materials)(?:\/|$)|(?:^|\/)(?:archive|legacy-desk-universes(?:-generated)?)(?:\/|$)/i.test(publicPath)) {
    throw new Error(`Retired desk artwork must stay outside the publish directory: ${relative}`);
  }
  if (!isApprovedResearchPdf(publicPath, bytes) && /(?:^|\/)(?:\.[^/]+|node_modules|references|workers|scripts|tests)(?:\/|$)|\.(?:pem|key|p12|map|log|pdf|docx?)$/i.test(relative)) {
    throw new Error(`Private or internal file in publish directory: ${relative}`);
  }
  if (bytes.length > 25 * 1024 * 1024) throw new Error(`Cloudflare asset exceeds 25 MiB: ${relative}`);
  if (/\.(?:html|css|js|json|txt|svg)$/i.test(relative)) {
    const source = bytes.toString('utf8');
    if (/assets\/(?:desk-universes|desk-materials)\//i.test(source)) {
      throw new Error(`Public file still references retired desk artwork: ${relative}`);
    }
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:github_pat_[A-Za-z0-9_]{40,}|gh[pousr]_[A-Za-z0-9]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{24,}|gsk_[A-Za-z0-9]{24,})\b/.test(source)) {
      throw new Error(`Credential-like value in public file: ${relative}`);
    }
  }
}

export async function buildPages({env = process.env, output = OUTPUT, check = true} = {}) {
  const config = resolveDeployment(env);
  if (check) await runChecks();
  // output overrides are for isolated tests; source dist/ must never be removed.
  const target = path.resolve(output);
  if (target === ROOT.replace(/\/$/, '') || target === SOURCE || SOURCE.startsWith(`${target}${path.sep}`)) throw new Error('Unsafe build output');
  await rm(target, {recursive: true, force: true});
  await mkdir(target, {recursive: true});
  await cp(SOURCE, target, {recursive: true, filter: source => !/\.md$|(?:^|\/)\.DS_Store$/i.test(source)});
  // Keep the full character homepage and its existing entry point available.
  await cp(path.join(SOURCE, 'index.html'), path.join(target, 'profile.html'));
  await cp(path.join(SOURCE, 'desk-universes.html'), path.join(target, 'index.html'));
  const characterEntry = await readFile(path.join(target, 'character-study.html'), 'utf8');
  await writeFile(path.join(target, 'character-study.html'), characterEntry.replaceAll('./index.html', './profile.html'));
  await writeFile(path.join(target, 'desk-chat-config.js'), `// Public API origin only; no credentials.\nexport const CHAT_API_BASE = ${JSON.stringify(config.apiOrigin)};\n`);
  const headers = [
    '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Frame-Options: SAMEORIGIN', '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    // Filenames are not content-hashed. Revalidate so returning visitors get updates.
    '  Cache-Control: public, max-age=0, must-revalidate',
    ...(config.environment === 'preview' ? ['  X-Robots-Tag: noindex, nofollow'] : []),
  ];
  for (const page of ['profile', 'character-study', 'character-study-legacy', 'motion-study', 'front-animation-review']) {
    for (const suffix of ['', '.html']) headers.push(`/${page}${suffix}`, '  X-Robots-Tag: noindex, nofollow');
  }
  await writeFile(path.join(target, '_headers'), `${headers.join('\n')}\n`);
  // Avoid Pages' default SPA fallback returning the homepage for missing assets/API paths.
  await writeFile(path.join(target, '404.html'), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>页面未找到 · Kai</title><main><h1>页面未找到</h1><p><a href="/">返回桌面</a></p></main></html>\n');
  let count = 0, total = 0;
  async function inspect(directory) {
    for (const entry of await readdir(directory, {withFileTypes: true})) {
      const file = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Symlinks are not publishable');
      if (entry.isDirectory()) { await inspect(file); continue; }
      const bytes = await readFile(file); assertPublishable(path.relative(target, file), bytes);
      count++; total += (await stat(file)).size;
    }
  }
  await inspect(target);
  if (count > 20000) throw new Error('Cloudflare Free file count exceeded');
  console.log(`Pages build: ${config.environment}; ${count} files; ${(total / 1048576).toFixed(1)} MiB; ${target}`);
  return {...config, output: target, count};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildPages().catch(error => { console.error(`Pages build failed: ${error.message}`); process.exitCode = 1; });
}
