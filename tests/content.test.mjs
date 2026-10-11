import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { IDS, CONTENT, UI } from '../dist/content.js';
import { EXPERIENCE } from '../dist/experience-copy.js';
import { validateContentData, validateExperienceData, validateProjectLinks, resolveLocalResource } from '../scripts/check.mjs';

const locales = ['zh-CN', 'en', 'ja'];
const allText = card => [card.title, card.kicker, card.summary, card.status, ...card.sections.map(section => section.body)].join(' ');

test('all nine cards and UI messages have complete, aligned translations', () => {
  assert.doesNotThrow(() => validateContentData({ IDS, CONTENT, UI }));
});

test('the cinematic experience dictionary covers all three languages', () => {
  assert.doesNotThrow(() => validateExperienceData(EXPERIENCE));
  for (const locale of locales) {
    for (const key of ['scene', 'skip', 'replay', 'cancel', 'error', 'copyManual', 'designNote']) {
      assert.ok(EXPERIENCE[locale][key]?.trim(), `${locale}: essential experience state ${key} is untranslated`);
    }
  }
});

test('experience validation rejects missing, empty, or mismatched translations', () => {
  const missingLocale = structuredClone(EXPERIENCE);
  delete missingLocale.ja;
  assert.throws(() => validateExperienceData(missingLocale), /missing ja/);
  const missingKey = structuredClone(EXPERIENCE);
  delete missingKey.en.cancel;
  assert.throws(() => validateExperienceData(missingKey), /EXPERIENCE keys differ/);
  const emptyState = structuredClone(EXPERIENCE);
  emptyState.ja.error = ' ';
  assert.throws(() => validateExperienceData(emptyState), /nonempty text/);
});

test('the schema check rejects a missing translation and mismatched reading anchors', () => {
  const missingUi = structuredClone({ IDS, CONTENT, UI });
  delete missingUi.UI.ja.close;
  assert.throws(() => validateContentData(missingUi), /UI keys differ/);
  const emptyUi = structuredClone({ IDS, CONTENT, UI });
  emptyUi.UI.en.copyFailed = ' ';
  assert.throws(() => validateContentData(emptyUi), /nonempty text/);
  const wrongAnchor = structuredClone({ IDS, CONTENT, UI });
  wrongAnchor.CONTENT.en['dream-home'].sections[0].id = 'untranslated-anchor';
  assert.throws(() => validateContentData(wrongAnchor), /section IDs differ/);
});

test('project stages and contributor boundaries remain distinct in every language', () => {
  const patterns = {
    'zh-CN': { huaweiRole: /参与/, launched: /上线/, independent: /独立/, demo: /试玩/, team: /团队|协作/, development: /开发/ },
    en: { huaweiRole: /contribut|participat|helped/i, launched: /launch|live|released/i, independent: /independent/i, demo: /demo|trial/i, team: /team/i, development: /development|developing/i },
    ja: { huaweiRole: /参加/, launched: /リリース|公開/, independent: /独立/, demo: /体験版|試用版/, team: /チーム/, development: /開発/ },
  };
  for (const locale of locales) {
    const cards = CONTENT[locale];
    const p = patterns[locale];
    assert.match(allText(cards['huawei-ai-support']), p.huaweiRole, `${locale}: Huawei must identify a contributor role`);
    assert.match(cards['huawei-ai-support'].status, p.launched, `${locale}: Huawei launch stage`);
    assert.match(allText(cards['dream-home']), p.independent, `${locale}: independent product design`);
    assert.match(cards['dream-home'].status, p.demo, `${locale}: Dream Home is a demo`);
    assert.match(allText(cards['nutrition-agent']), p.team, `${locale}: health assistant is a team project`);
    assert.match(cards['nutrition-agent'].status, p.development, `${locale}: health assistant is in development`);
    assert.doesNotMatch(cards['nutrition-agent'].status, p.launched, `${locale}: development must not become launched`);
  }
});

test('Dream Home retains more-than-20 playtesters without inventing measured impact', () => {
  for (const locale of locales) {
    const card = CONTENT[locale]['dream-home'];
    assert.ok(card.facts.some(fact => /20/.test(fact.value)), `${locale}: playtester count missing`);
    assert.match(allText(card), /20余|more than 20|20人を超える/, `${locale}: more-than-20 qualification missing`);
    assert.doesNotMatch(allText(card), /\d+(?:\.\d+)?\s*[%％]/, `${locale}: no percentage impact has been supplied`);
  }
});

test('cooking and food, travel, then F1 stay in the confirmed interest order', () => {
  assert.deepEqual(IDS.filter(id => ['cooking-food', 'travel', 'f1'].includes(id)), ['cooking-food', 'travel', 'f1']);
  const preferences = { 'zh-CN': [/勒克莱尔/, /法拉利/], en: [/Leclerc/i, /Ferrari/i], ja: [/ルクレール/, /フェラーリ/] };
  for (const locale of locales) {
    for (const name of preferences[locale]) assert.match(allText(CONTENT[locale].f1), name);
    assert.doesNotMatch(allText(CONTENT[locale].f1), /网球|tennis|テニス/i);
    assert.match(allText(CONTENT[locale].intj), /自报|self-reported|自己申告/i, `${locale}: INTJ must remain self-reported`);
  }
});

test('unprovided project destinations remain absent, while optional links are handled safely', () => {
  for (const locale of locales) {
    for (const id of ['huawei-ai-support', 'dream-home', 'nutrition-agent']) {
      const links = CONTENT[locale][id].links;
      assert.ok(links == null || (Array.isArray(links) && links.length === 0), `${locale}.${id}: no project destination has been supplied`);
    }
  }
  for (const absent of [undefined, null, []]) assert.doesNotThrow(() => validateProjectLinks(absent));
  assert.throws(() => validateProjectLinks([{ href: 'https://example.com/demo' }]), /placeholder/);
  assert.throws(() => validateProjectLinks(['#']), /placeholder/);
  assert.throws(() => validateProjectLinks(['javascript:alert(1)']), /unsafe/);
  assert.doesNotThrow(() => validateProjectLinks([{ href: './project.html' }]));
});

test('local resource resolution accepts relative site files and skips non-file URLs', () => {
  const dist = path.resolve('/tmp/portfolio-check/dist');
  const index = path.join(dist, 'index.html');
  assert.equal(resolveLocalResource('./app.js?v=2#module', index, dist), path.join(dist, 'app.js'));
  assert.equal(resolveLocalResource('/favicon.svg', index, dist), path.join(dist, 'favicon.svg'));
  assert.equal(resolveLocalResource('../app.js', path.join(dist, 'nested', 'page.html'), dist), path.join(dist, 'app.js'));
  assert.equal(resolveLocalResource('mailto:xxcsyar@gmail.com', index, dist), null);
  assert.equal(resolveLocalResource('#main', index, dist), null);
  assert.equal(resolveLocalResource('https://example.org/image.png', index, dist), null);
  assert.throws(() => resolveLocalResource('../references/resume-source.docx', index, dist), /escapes dist/);
});
