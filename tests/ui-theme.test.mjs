import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { themeRegistry, createThemeProvider } from '../dist/ui/theme-provider.js';

const registrySource = await readFile(new URL('../dist/ui/theme-registry.js', import.meta.url), 'utf8');
const bootstrapSource = await readFile(new URL('../dist/ui/theme-bootstrap.js', import.meta.url), 'utf8');

function fixture(initial, saved = null) {
  const properties = new Map([['--unrelated', 'unchanged']]);
  const root = { dataset: { scene: 'untouched', ...(initial ? { uiTheme: initial } : {}) }, style: { setProperty(name, value) { properties.set(name, value); } } };
  const values = new Map([['selectedUniverse', saved], ['desk-boom-muted', 'true'], ['yaohai-locale', 'ja']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  return { root, properties, values, storage };
}
function runBootstrap(storageDescriptor) {
  const f = fixture();
  const global = { document: { documentElement: f.root } };
  Object.defineProperty(global, 'localStorage', storageDescriptor);
  const context = vm.createContext(global);
  vm.runInContext(registrySource, context);
  vm.runInContext(bootstrapSource, context);
  return { ...f, global, context };
}

test('registry exposes exactly five deeply immutable UI definitions with complete tokens', () => {
  assert.deepEqual(themeRegistry.ids, ['comic', 'cyberpunk', 'pixel', 'blueprint', 'retro']);
  assert.equal(themeRegistry.defaultThemeId, 'comic');
  assert.equal(themeRegistry.storageKey, 'selectedUniverse');
  const keys = Object.keys(themeRegistry.themes[0].tokens).sort();
  for (const theme of themeRegistry.themes) {
    assert.deepEqual(Object.keys(theme.tokens).sort(), keys);
    assert.ok(theme.tokens['--ui-control-min-size'] === '44px');
    assert.ok(Object.isFrozen(theme) && Object.isFrozen(theme.tokens) && Object.isFrozen(theme.colors));
    assert.ok(Object.values(theme.tokens).every(value => typeof value === 'string' && value.length > 0));
    assert.ok(['buttonStyle', 'cardStyle', 'modalStyle', 'inputStyle', 'navigationStyle', 'animationStyle'].every(key => theme[key]));
  }
  assert.equal(new Set(themeRegistry.themes.map(theme => theme.shadows['shadow-panel'])).size, 5);
  assert.equal(themeRegistry.getTheme('__proto__'), undefined);
  assert.equal(themeRegistry.isThemeId('watercolor'), false);
  assert.throws(() => { themeRegistry.themes[0].colors.text = '#000'; }, TypeError);
});

test('synchronous bootstrap restores stored tokens before the provider and never writes storage', () => {
  const reads = [];
  const f = runBootstrap({ value: { getItem(key) { reads.push(key); return 'cyberpunk'; }, setItem() { assert.fail('bootstrap should only read'); } } });
  assert.deepEqual(reads, ['selectedUniverse']);
  assert.equal(f.root.dataset.uiTheme, 'cyberpunk');
  assert.equal(f.properties.get('--ui-surface'), '#191731');
  const registry = f.global.KaiUIThemeRegistry;
  vm.runInContext(registrySource, f.context);
  assert.equal(f.global.KaiUIThemeRegistry, registry, 'classic and ESM evaluation must share the same registry');
});

test('bootstrap safely defaults for missing, corrupt, legacy, or inaccessible storage', () => {
  const descriptors = [
    { value: undefined },
    { value: { getItem: () => null } },
    { value: { getItem: () => '{broken json' } },
    { value: { getItem: () => 'watercolor' } },
    { value: { getItem() { throw new Error('denied'); } } },
    { get() { throw new Error('SecurityError'); } },
  ];
  for (const descriptor of descriptors) {
    const f = runBootstrap(descriptor);
    assert.equal(f.root.dataset.uiTheme, 'comic');
    assert.equal(f.properties.get('--ui-surface'), '#FFF4D6');
  }
});

test('provider honors valid bootstrap state without reading storage again, or restores without bootstrap', () => {
  const f = fixture('pixel');
  const bootstrapped = createThemeProvider({ root: f.root, storage: { getItem() { assert.fail('valid bootstrap should be retained'); } } });
  assert.equal(bootstrapped.getTheme().themeId, 'pixel');
  const other = fixture('invalid', 'retro');
  assert.equal(createThemeProvider(other).getTheme().themeId, 'retro');
  const absent = fixture();
  assert.equal(createThemeProvider(absent).getTheme().themeId, 'comic');
});

test('switching preserves mounted content, scene state, and active requests without invoking page APIs', t => {
  const f = fixture('comic');
  const appState = { sceneImage: { src: 'locked-scene.png' }, camera: { transform: 'matrix(2,0,0,2,0,0)' }, panel: { open: true, scrollTop: 138 }, draft: '正在输入', selection: [1, 3], liveRequest: { aborted: false } };
  const mountedChildren = [appState.sceneImage, appState.camera, appState.panel, appState.liveRequest];
  f.root.children = mountedChildren;
  f.root.querySelector = () => assert.fail('theme service must not reach into module content');
  f.root.replaceChildren = () => assert.fail('theme service must not remount content');
  f.root.focus = () => assert.fail('theme service must not steal focus');
  for (const [name, value] of Object.entries({
    document: { documentElement: f.root, activeElement: appState.panel, querySelector: () => assert.fail('theme service must not query business content') },
    fetch: () => assert.fail('theme selection must not call a network API'),
    history: { replaceState: () => assert.fail('theme selection must not alter routing') },
  })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
  }
  const before = structuredClone(appState);
  const provider = createThemeProvider(f);
  for (const id of themeRegistry.ids) provider.setTheme(id);
  assert.equal(f.root.dataset.uiTheme, 'retro');
  assert.equal(f.values.get('selectedUniverse'), 'retro');
  assert.equal(f.values.get('desk-boom-muted'), 'true');
  assert.equal(f.values.get('yaohai-locale'), 'ja');
  assert.equal(f.root.dataset.scene, 'untouched');
  assert.equal(f.properties.get('--unrelated'), 'unchanged');
  assert.equal(f.root.children, mountedChildren);
  assert.equal(f.root.children[0], appState.sceneImage);
  assert.equal(document.activeElement, appState.panel);
  assert.deepEqual(appState, before);
  assert.deepEqual([...f.properties.keys()].filter(name => !name.startsWith('--ui-')), ['--unrelated']);
});

test('preference survives a new provider, with write failure and opt-out leaving current page usable', () => {
  const f = fixture();
  const provider = createThemeProvider(f);
  provider.setTheme('blueprint');
  assert.equal(createThemeProvider({ root: fixture().root, storage: f.storage }).getTheme().themeId, 'blueprint');
  provider.setTheme('pixel', { persist: false });
  assert.equal(provider.getTheme().themeId, 'pixel');
  assert.equal(f.values.get('selectedUniverse'), 'blueprint');
  const blocked = createThemeProvider({ root: fixture().root, storage: { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } } });
  assert.equal(blocked.getTheme().themeId, 'comic');
  assert.equal(blocked.setTheme('cyberpunk').themeId, 'cyberpunk');
});

test('subscribers observe committed tokens once, support immediate subscription, and unsubscribe cleanly', () => {
  const f = fixture('comic'), provider = createThemeProvider(f), calls = [];
  const remove = provider.subscribe((theme, previous) => {
    assert.equal(f.root.dataset.uiTheme, theme.themeId);
    assert.equal(f.properties.get('--ui-surface'), theme.tokens['--ui-surface']);
    calls.push([theme.themeId, previous?.themeId ?? null]);
  }, { immediate: true });
  provider.setTheme('comic');
  provider.setTheme('not-a-theme');
  provider.setTheme('__proto__');
  provider.setTheme('cyberpunk');
  remove(); provider.setTheme('pixel');
  assert.deepEqual(calls, [['comic', null], ['cyberpunk', 'comic']]);
});

test('rapid and reentrant choices finish on the latest theme without stale notifications', () => {
  const f = fixture('comic'), provider = createThemeProvider(f), observed = [];
  provider.subscribe(theme => { if (theme.themeId === 'cyberpunk') provider.setTheme('pixel'); });
  provider.subscribe(theme => observed.push(theme.themeId));
  provider.setTheme('cyberpunk');
  assert.deepEqual(observed, ['pixel']);
  for (let i = 0; i < 20; i++) provider.cycle();
  assert.equal(provider.getTheme().themeId, 'pixel');
  assert.equal(f.values.get('selectedUniverse'), 'pixel');
  assert.equal(provider.cycle(-3).themeId, 'retro');
  assert.equal(provider.cycle(1).themeId, 'comic');
  assert.equal(provider.cycle(Infinity).themeId, 'comic');
});

test('one failed subscriber cannot interrupt theme commit or other subscribers', () => {
  const f = fixture('comic'), errors = [], calls = [];
  const provider = createThemeProvider({ ...f, onError: error => errors.push(error.message) });
  provider.subscribe(() => { throw new Error('subscriber failed'); });
  provider.subscribe(theme => calls.push(theme.themeId));
  provider.setTheme('blueprint');
  assert.deepEqual(errors, ['subscriber failed']);
  assert.deepEqual(calls, ['blueprint']);
  assert.equal(f.root.dataset.uiTheme, 'blueprint');
});

test('every theme keeps readable body, secondary and primary-control text contrast', () => {
  const luminance = hex => {
    const channels = [1,3,5].map(offset => parseInt(hex.slice(offset, offset + 2),16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  const ratio = (a,b) => {
    const [dark,light] = [luminance(a),luminance(b)].sort((x,y) => x-y);
    return (light + .05) / (dark + .05);
  };
  for (const theme of themeRegistry.themes) {
    for (const foreground of ['text','muted','primary']) {
      for (const surface of ['surface','surface-raised']) {
        assert.ok(ratio(theme.colors[foreground],theme.colors[surface]) >= 4.5,
          `${theme.themeId}: ${foreground} on ${surface} must reach 4.5:1`);
      }
    }
  }
});
