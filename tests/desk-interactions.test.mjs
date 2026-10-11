import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeskInteractions } from '../dist/desk-interactions.js';

// A small DOM substitute models the lifecycle features involved here: queued
// native close events and the browser refusing to focus a hidden dialog child.
function fixture(t) {
  const originals = new Map(['window', 'document', 'innerWidth'].map(key => [key, globalThis[key]]));
  const closeEvents = [], nodes = [];
  let doc;
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.children = []; this.parentElement = null;
      this.dataset = {}; this.style = {}; this.attributes = new Map(); this.listeners = new Map();
      this.className = ''; this.open = false; this.hidden = false; this.id = '';
      this.classList = {
        contains: name => this.className.split(' ').includes(name),
        add: (...names) => { this.className = [...new Set([...this.className.split(' ').filter(Boolean), ...names])].join(' '); },
        remove: name => { this.className = this.className.split(' ').filter(value => value !== name).join(' '); },
        toggle: (name, enabled) => enabled ? this.classList.add(name) : this.classList.remove(name),
      };
      nodes.push(this);
    }
    setAttribute(key, value) { this.attributes.set(key, String(value)); }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    addEventListener(type, callback) { const set = this.listeners.get(type) || new Set(); set.add(callback); this.listeners.set(type, set); }
    removeEventListener(type, callback) { this.listeners.get(type)?.delete(callback); }
    send(type, values = {}) {
      const event = { target: this, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() {}, ...values };
      for (const callback of this.listeners.get(type) || []) callback(event);
      return event;
    }
    append(...children) { for (const child of children) { child.remove(); child.parentElement = this; this.children.push(child); } }
    prepend(child) { child.remove(); child.parentElement = this; this.children.unshift(child); }
    remove() { if (this.parentElement) { this.parentElement.children = this.parentElement.children.filter(node => node !== this); this.parentElement = null; } }
    get isConnected() { return this === doc.body || Boolean(this.parentElement?.isConnected); }
    contains(target) { return target === this || this.children.some(child => child.contains(target)); }
    matches(selector) {
      if (selector === 'dialog:modal') return this.tagName === 'DIALOG' && this.open && this.modal;
      if (selector === 'dialog:not([open])') return this.tagName === 'DIALOG' && !this.open;
      if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
      if (selector.startsWith('[data-panel-shortcut=')) return this.dataset.panelShortcut === selector.match(/="([^"]+)"/)?.[1];
      return this.tagName.toLowerCase() === selector;
    }
    closest(selector) { return selector.split(',').some(part => this.matches(part.trim())) ? this : this.parentElement?.closest(selector) || null; }
    querySelectorAll(selector) { return this.children.flatMap(child => [...(selector.split(',').some(part => child.matches(part.trim())) ? [child] : []), ...child.querySelectorAll(selector)]); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getClientRects() { return !this.isConnected || this.hidden || this.closest('dialog:not([open])') ? [] : [this.getBoundingClientRect()]; }
    getBoundingClientRect() { return { left: 100, top: 120, width: 200, height: 100 }; }
    focus() { if (!this.getClientRects().length) return; doc.activeElement = this; this.send('focus'); }
    show() { this.open = true; }
    close() { if (!this.open) return; this.open = false; closeEvents.push(() => this.send('close')); }
  }
  doc = new Element('document'); doc.body = new Element('body'); doc.activeElement = doc.body;
  doc.createElement = tag => new Element(tag);
  doc.querySelectorAll = selector => doc.body.querySelectorAll(selector);
  doc.querySelector = selector => doc.body.querySelector(selector);
  globalThis.document = doc; globalThis.window = new Element('window'); globalThis.innerWidth = 1440;
  const app = new Element(), artboard = new Element(), tooltip = new Element();
  doc.body.append(app, tooltip); app.append(artboard); app.dataset.style = 'comic';
  const cameraCalls = [];
  const camera = {
    focus: (...args) => { cameraCalls.push(['focus', ...args]); return Promise.resolve(true); },
    restore: (...args) => { cameraCalls.push(['restore', ...args]); return Promise.resolve(true); },
  };
  const panels = createDeskInteractions({ app, artboard, camera, tooltip });
  function panel(id) {
    const trigger = new Element('button'), dialog = new Element('dialog'), hooks = [];
    artboard.append(trigger);
    const api = panels.bindPanel({ id, label: id, dialog, trigger, quad: [[1, 1], [2, 1], [2, 2], [1, 2]],
      onOpen() { assert.equal(dialog.open, true); hooks.push('open'); }, onClose() { hooks.push('close'); },
    });
    return { ...api, trigger, dialog, hooks };
  }
  t.after(() => {
    panels.destroy();
    for (const [key, value] of originals) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  });
  return { panels, panel, app, artboard, doc, Element, cameraCalls,
    flushClose() { const callbacks = closeEvents.splice(0); callbacks.forEach(callback => callback()); },
  };
}

test('switching panels closes the old sibling once and leaves the new sibling active after queued close events', t => {
  const f = fixture(t), weather = f.panel('weather'), news = f.panel('news');
  weather.trigger.focus(); weather.open(); news.trigger.focus(); news.open();
  assert.equal(weather.dialog.open, false); assert.equal(news.dialog.open, true);
  assert.deepEqual(weather.hooks, ['open', 'close']); assert.deepEqual(news.hooks, ['open']);
  assert.equal(weather.trigger.getAttribute('aria-expanded'), 'false'); assert.equal(news.trigger.getAttribute('aria-expanded'), 'true');
  f.flushClose(); assert.equal(f.app.dataset.panelOpen, 'news');
  assert.equal(f.cameraCalls.filter(([name]) => name === 'restore').length, 0);
  news.close(); assert.equal(f.doc.activeElement, news.trigger);
  assert.equal(f.cameraCalls.filter(([name]) => name === 'restore').length, 1);
});

test('rapid close and reopen ignores the queued close event from the previous opening', t => {
  const f = fixture(t), weather = f.panel('weather');
  weather.trigger.focus(); weather.open(); weather.close(); weather.open(); f.flushClose();
  assert.equal(weather.dialog.open, true); assert.equal(f.app.dataset.panelOpen, 'weather');
  assert.deepEqual(weather.hooks, ['open', 'close', 'open']);
  weather.close(); f.flushClose(); assert.deepEqual(weather.hooks, ['open', 'close', 'open', 'close']);
});

test('closing a sibling opened while focus remained inside the old dialog returns focus to a visible object', t => {
  const f = fixture(t), weather = f.panel('weather'), news = f.panel('news');
  weather.trigger.focus(); weather.open();
  // Models programmatic shortcuts and browsers that do not focus clicked buttons.
  assert.equal(f.doc.activeElement.closest('dialog'), weather.dialog);
  news.open(); news.close();
  assert.equal(f.doc.activeElement, news.trigger);
  assert.ok(f.doc.activeElement.getClientRects().length);
});

test('Escape preserves deeper modal dialogs, then closes one sibling and restores focus', t => {
  const f = fixture(t), news = f.panel('news'), viewer = new f.Element('dialog');
  news.trigger.focus(); news.open(); f.doc.body.append(viewer); viewer.modal = true; viewer.show();
  const first = f.doc.send('keydown', { key: 'Escape' }); assert.equal(first.defaultPrevented, undefined); assert.equal(news.dialog.open, true);
  viewer.close(); const second = f.doc.send('keydown', { key: 'Escape' });
  assert.equal(second.defaultPrevented, true); assert.equal(news.dialog.open, false); assert.equal(f.doc.activeElement, news.trigger);
});
