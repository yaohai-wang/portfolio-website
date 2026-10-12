import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isApprovedResearchPdf } from './research-publications.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const LOCALES = ['zh-CN', 'en', 'ja'];
const EXPECTED_IDS = ['huawei-ai-support', 'dream-home', 'nutrition-agent', 'science-tokyo', 'architecture-research', 'cooking-food', 'travel', 'f1', 'intj'];
const CARD_FIELDS = ['title', 'kicker', 'summary', 'sections', 'facts', 'tags', 'status', 'category'];

function text(value, label) {
  assert.ok(typeof value === 'string' && value.trim(), `${label} must be nonempty text`);
}

export function validateExperienceData(EXPERIENCE) {
  assert.ok(EXPERIENCE && typeof EXPERIENCE === 'object', 'EXPERIENCE dictionary is missing');
  const baseline = EXPERIENCE['zh-CN'];
  assert.ok(baseline && typeof baseline === 'object', 'EXPERIENCE is missing zh-CN');
  const keys = Object.keys(baseline).sort();
  assert.ok(keys.length > 0, 'EXPERIENCE dictionary is empty');
  for (const locale of LOCALES) {
    assert.ok(EXPERIENCE[locale] && typeof EXPERIENCE[locale] === 'object', `EXPERIENCE is missing ${locale}`);
    assert.deepEqual(Object.keys(EXPERIENCE[locale]).sort(), keys, `${locale}: EXPERIENCE keys differ`);
    for (const [key, value] of Object.entries(EXPERIENCE[locale])) text(value, `${locale}.EXPERIENCE.${key}`);
  }
}

export function validateProjectLinks(links, label = 'project links') {
  if (links == null) return;
  assert.ok(Array.isArray(links), `${label} must be an array or absent`);
  for (const link of links) {
    const href = typeof link === 'string' ? link : link?.href ?? link?.url;
    text(href, label);
    assert.ok(!/^(?:#|javascript:)|(?:example\.(?:com|org|net)|localhost|127\.0\.0\.1|【待补充】|\bTODO\b)/i.test(href), `${label} contains a placeholder or unsafe link`);
  }
}

export function validateContentData({ IDS, CONTENT, UI }) {
  assert.deepEqual(IDS, EXPECTED_IDS, 'Nine content IDs and their order must match the PRD');
  const uiKeys = Object.keys(UI['zh-CN']).sort();
  assert.ok(uiKeys.length > 0, 'UI dictionary is empty');
  for (const locale of LOCALES) {
    assert.ok(CONTENT[locale] && UI[locale], `Missing locale ${locale}`);
    assert.deepEqual(Object.keys(CONTENT[locale]).sort(), [...IDS].sort(), `${locale}: content IDs differ`);
    assert.deepEqual(Object.keys(UI[locale]).sort(), uiKeys, `${locale}: UI keys differ`);
    for (const [key, value] of Object.entries(UI[locale])) text(value, `${locale}.UI.${key}`);
    for (const id of IDS) {
      const card = CONTENT[locale][id];
      const label = `${locale}.${id}`;
      const baseline = CONTENT['zh-CN'][id];
      for (const key of CARD_FIELDS) assert.ok(Object.hasOwn(card, key), `${label}: missing ${key}`);
      assert.deepEqual(Object.keys(card).sort(), Object.keys(baseline).sort(), `${label}: card fields differ`);
      for (const key of ['title', 'kicker', 'summary', 'status']) text(card[key], `${label}.${key}`);
      assert.ok(['work', 'experience', 'about'].includes(card.category), `${label}: invalid category`);
      assert.equal(card.category, baseline.category, `${label}: category differs by language`);
      assert.ok(Array.isArray(card.sections) && card.sections.length, `${label}: sections are missing`);
      assert.deepEqual(card.sections.map(section => section.id), baseline.sections.map(section => section.id), `${label}: section IDs differ`);
      assert.equal(new Set(card.sections.map(section => section.id)).size, card.sections.length, `${label}: duplicate section IDs`);
      for (const section of card.sections) for (const key of ['id', 'title', 'body']) text(section[key], `${label}.section.${key}`);
      assert.ok(Array.isArray(card.facts), `${label}: facts must be an array`);
      assert.equal(card.facts.length, baseline.facts.length, `${label}: fact counts differ`);
      for (const fact of card.facts) for (const key of ['value', 'label']) text(fact[key], `${label}.fact.${key}`);
      assert.ok(Array.isArray(card.tags), `${label}: tags must be an array`);
      assert.equal(card.tags.length, baseline.tags.length, `${label}: tag counts differ`);
      for (const tag of card.tags) text(tag, `${label}.tag`);
      validateProjectLinks(card.links, label);
      assert.ok(!/【待补充】/.test(JSON.stringify(card)), `${label}: internal placeholder text is public`);
    }
  }
}

// Resolve ordinary relative and site-root URLs against the public dist directory.
// A URL such as ./app.js is a valid local resource, not an external-link error.
export function resolveLocalResource(raw, sourceFile, distRoot = DIST) {
  const href = raw.trim().replaceAll('&amp;', '&');
  if (!href || href.startsWith('#') || /^(?:mailto:|tel:|https?:|data:|blob:|\/\/)/i.test(href)) return null;
  assert.ok(!/^[a-z][a-z\d+.-]*:/i.test(href), `${sourceFile}: unsupported resource URL ${href}`);
  // Interpolated runtime URLs need the browser flow checks, not guessed filenames.
  if (href.includes('${') || href.includes('{{')) return null;
  const pathname = decodeURIComponent(href.split(/[?#]/, 1)[0]);
  if (!pathname) return null;
  const base = path.resolve(distRoot);
  const target = pathname.startsWith('/')
    ? path.resolve(base, `.${pathname}`)
    : path.resolve(path.dirname(sourceFile), pathname);
  const relative = path.relative(base, target);
  assert.ok(relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative), `${sourceFile}: local resource escapes dist: ${href}`);
  return target;
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    assert.ok(!entry.isSymbolicLink(), `Public directory contains a symlink: ${filename}`);
    return entry.isDirectory() ? walk(filename) : [filename];
  });
}

function resourceReferences(filename, source) {
  const references = [];
  if (/\.(?:html|svg|js|mjs)$/i.test(filename)) {
    for (const match of source.matchAll(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/g)) references.push(match[2]);
  }
  if (/\.(?:html|css)$/i.test(filename)) {
    for (const match of source.matchAll(/url\(\s*(["']?)([^)"']+)\1\s*\)/g)) references.push(match[2].trim());
  }
  if (/\.(?:js|mjs)$/i.test(filename)) {
    for (const match of source.matchAll(/\b(?:import|export)\s+(?:[^;'"`]*?\s+from\s*)?(["'])([^"']+)\1/g)) references.push(match[2]);
    for (const match of source.matchAll(/\bimport\s*\(\s*(["'])([^"']+)\1\s*\)/g)) references.push(match[2]);
    for (const match of source.matchAll(/new\s+URL\s*\(\s*(["'])([^"']+)\1\s*,\s*import\.meta\.url/g)) references.push(match[2]);
  }
  return references;
}

function assertPublicFiles(files) {
  const privateDirectory = path.join(ROOT, '..', 'references');
  const privateFiles = fs.existsSync(privateDirectory)
    ? walk(privateDirectory).map(filename => ({ size: fs.statSync(filename).size, buffer: fs.readFileSync(filename) }))
    : [];
  for (const filename of files) {
    const relative = path.relative(DIST, filename);
    if (isApprovedResearchPdf(relative, fs.readFileSync(filename))) continue;
    assert.ok(!/(?:^|[/\\])references(?:[/\\]|$)|\.(?:docx?|pdf)$/i.test(relative), `Private source document included in dist: ${relative}`);
    assert.ok(!/(?:resume-source|original-concept|portrait-0[1-4]|codex-clipboard|character-style)/i.test(relative), `Private reference asset included in dist: ${relative}`);
    const size = fs.statSync(filename).size;
    for (const original of privateFiles.filter(file => file.size === size)) {
      assert.ok(!fs.readFileSync(filename).equals(original.buffer), `An original reference was copied into dist: ${relative}`);
    }
  }
}

export async function runChecks() {
  const data = await import(pathToFileURL(path.join(DIST, 'content.js')));
  validateContentData(data);
  const { EXPERIENCE } = await import(pathToFileURL(path.join(DIST, 'experience-copy.js')));
  validateExperienceData(EXPERIENCE);
  const app = fs.readFileSync(path.join(DIST, 'app.js'), 'utf8');
  for (const match of app.matchAll(/\bexperience\(\s*(['"])([^'"]+)\1\s*\)/g)) {
    assert.ok(Object.hasOwn(EXPERIENCE['zh-CN'], match[2]), `app.js uses an unknown EXPERIENCE key: ${match[2]}`);
  }
  for (const value of ['xxcsyar@gmail.com', 'Yaooioo']) assert.ok(app.includes(value), `app.js is missing the exact contact value ${value}`);
  const files = walk(DIST);
  assertPublicFiles(files);
  const license = fs.readFileSync(path.join(DIST, 'vendor', 'three-LICENSE.txt'), 'utf8');
  assert.ok(/MIT License|Permission is hereby granted/i.test(license), 'Three.js license is missing or incomplete');
  const resources = new Set();
  for (const filename of files.filter(file => /\.(?:html|svg|css|js|mjs)$/i.test(file))) {
    const source = fs.readFileSync(filename, 'utf8');
    for (const href of resourceReferences(filename, source)) {
      let target = resolveLocalResource(href, filename);
      if (!target) continue;
      assert.ok(fs.existsSync(target), `${path.relative(DIST, filename)} references a missing local resource: ${href}`);
      if (fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
      assert.ok(fs.existsSync(target) && fs.statSync(target).isFile(), `Local resource is not a file: ${href}`);
      resources.add(target);
    }
  }
  console.log(`check: PASS — 3 languages, 9 cards, ${Object.keys(data.UI.en).length} UI + ${Object.keys(EXPERIENCE.en).length} experience keys, ${resources.size} local resources`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runChecks().catch(error => {
    console.error(`check: FAIL — ${error.message}`);
    process.exitCode = 1;
  });
}
