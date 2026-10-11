import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeskCamera } from '../dist/desk-camera.js';
import { deskLayout } from '../dist/desk-layout.js';

function surface() {
  const listeners = new Map(), classes = new Set(), captures = new Set();
  return {
    style: {}, rect: { left: 0, top: 0, width: 1600, height: 1000 },
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
    closest() { return false; },
    getBoundingClientRect() { return { ...this.rect }; },
    setPointerCapture(id) { captures.add(id); },
    hasPointerCapture(id) { return captures.has(id); },
    releasePointerCapture(id) { captures.delete(id); },
    addEventListener(type, listener) { listeners.set(type, listener); },
    removeEventListener(type) { listeners.delete(type); },
    send(type, values = {}) {
      const event = { target: this, pointerType: 'mouse', pointerId: 1, button: 0,
        clientX: 800, clientY: 500, preventDefault() {}, stopImmediatePropagation() {}, ...values };
      listeners.get(type)?.(event);
      return event;
    },
  };
}

function fixture(t, options = {}) {
  const originals = new Map(['window', 'ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame'].map(key => [key, globalThis[key]]));
  const jobs = new Map();
  let nextId = 0;
  globalThis.window = surface();
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  globalThis.requestAnimationFrame = callback => { const id = ++nextId; jobs.set(id, callback); return id; };
  globalThis.cancelAnimationFrame = id => jobs.delete(id);
  const viewport = surface(), frame = surface();
  const camera = createDeskCamera({ viewport, frame, sourceWidth: 1600, sourceHeight: 1000, reducedMotion: false, ...options });
  t.after(() => {
    camera.destroy();
    for (const [key, value] of originals) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  });
  return { camera, viewport, frame, jobs, tick(now) {
    const pending = [...jobs.values()]; jobs.clear(); pending.forEach(callback => callback(now));
  } };
}
const view = camera => { const { cx, cy, zoom } = camera.getState(); return { cx, cy, zoom }; };

test('the saved monitor projection is a visible ordered quadrilateral inside the shared render', () => {
  const [tl, tr, br, bl] = deskLayout.monitorQuad;
  assert.equal(deskLayout.sourceWidth, 1600);
  assert.equal(deskLayout.sourceHeight, 1000);
  assert.ok(deskLayout.monitorQuad.flat().every(value => Number.isFinite(value) && value > 0 && value < 100));
  assert.ok(tl[0] < tr[0] && bl[0] < br[0] && tl[1] < bl[1] && tr[1] < br[1]);
});

test('focus fits the monitor and restores the view from before the first focus', async t => {
  const f = fixture(t, { reducedMotion: true });
  await f.camera.animateTo({ cx: 850, cy: 450, zoom: 1.4 });
  const before = view(f.camera);
  assert.equal(await f.camera.focus(deskLayout.monitorQuad), true);
  assert.ok(f.camera.getState().zoom > before.zoom);
  const { imageBounds, scale } = f.camera.getState();
  for (const [x, y] of deskLayout.monitorQuad) {
    const screenX = imageBounds.left + x * 16 * scale;
    const screenY = imageBounds.top + y * 10 * scale;
    assert.ok(screenX > 0 && screenX < 1600 && screenY > 0 && screenY < 1000);
  }
  await f.camera.focus(deskLayout.monitorQuad, { padding: 1.1 });
  assert.equal(await f.camera.restore(), true);
  assert.deepEqual(view(f.camera), before);
  assert.equal(await f.camera.restore(), false);
  assert.equal(f.jobs.size, 0);
});

test('camera travel is smooth and a new transition resolves the preceding one as cancelled', async t => {
  const f = fixture(t);
  const first = f.camera.focus(deskLayout.monitorQuad, { duration: 600 });
  f.tick(0); f.tick(200);
  const intermediate = view(f.camera);
  assert.ok(intermediate.zoom > 1 && intermediate.zoom < 3);
  const returning = f.camera.restore({ duration: 400 });
  assert.equal(await first, false);
  f.tick(200); f.tick(400);
  assert.ok(f.camera.getState().zoom < intermediate.zoom && f.camera.getState().zoom > 1);
  f.tick(600);
  assert.equal(await returning, true);
  assert.deepEqual(view(f.camera), { cx: 800, cy: 500, zoom: 1 });
  assert.equal(f.jobs.size, 0);
});

test('reopening while returning keeps the original pre-chat view for the next close', async t => {
  const f = fixture(t);
  await f.camera.animateTo({ cx: 850, cy: 450, zoom: 1.4 }, { duration: 0 });
  const before = view(f.camera);
  await f.camera.focus(deskLayout.monitorQuad, { duration: 0 });
  const firstReturn = f.camera.restore({ duration: 600 });
  f.tick(0); f.tick(150);
  const reopened = f.camera.focus(deskLayout.monitorQuad, { duration: 200 });
  assert.equal(await firstReturn, false);
  f.tick(150); f.tick(350);
  assert.equal(await reopened, true);
  assert.equal(await f.camera.restore({ duration: 0 }), true);
  assert.deepEqual(view(f.camera), before);
});

test('an immediate reopen cannot lose the saved view to a previous restore microtask', async t => {
  const f = fixture(t, { reducedMotion: true });
  await f.camera.animateTo({ cx: 850, cy: 450, zoom: 1.4 });
  const before = view(f.camera);
  await f.camera.focus(deskLayout.monitorQuad);
  const closed = f.camera.restore();
  const reopened = f.camera.focus(deskLayout.monitorQuad);
  await Promise.all([closed, reopened]);
  assert.equal(await f.camera.restore(), true);
  assert.deepEqual(view(f.camera), before);
});

test('an off-center focus fits its available area and still restores the original view', async t => {
  const f = fixture(t, { reducedMotion: true });
  const before = view(f.camera);
  await f.camera.focus(deskLayout.monitorQuad, { anchor: { x: 0.3, y: 0.5 } });
  const { imageBounds, scale } = f.camera.getState();
  const points = deskLayout.monitorQuad.map(([x, y]) => [imageBounds.left + x * 16 * scale, imageBounds.top + y * 10 * scale]);
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 480) < 0.001);
  assert.ok(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - 500) < 0.001);
  assert.ok(Math.min(...xs) > 0 && Math.max(...xs) < 960 && Math.min(...ys) > 0 && Math.max(...ys) < 1000);
  await f.camera.restore();
  assert.deepEqual(view(f.camera), before);
});

test('mobile panels frame small objects in the upper stage and restore the full-height view', async t => {
  const f = fixture(t, { reducedMotion: true });
  f.viewport.rect.width = 390; f.viewport.rect.height = 844; f.camera.resize();
  const before = view(f.camera);
  f.viewport.rect.height = 372;
  const box = deskLayout.cameraBounds;
  const quad = [[box.left,box.top],[box.right,box.top],[box.right,box.bottom],[box.left,box.bottom]];
  await f.camera.focus(quad, { anchor: { x: .5, y: .55 }, maxZoom: 3.2 });
  assert.ok(f.camera.getState().zoom <= 3.2);
  const { imageBounds, scale } = f.camera.getState();
  for (const [x,y] of quad) {
    assert.ok(imageBounds.left + x * 16 * scale > 0 && imageBounds.left + x * 16 * scale < 390);
    assert.ok(imageBounds.top + y * 10 * scale > 0 && imageBounds.top + y * 10 * scale < 372);
  }
  f.viewport.rect.height = 844;
  await f.camera.restore();
  assert.equal(f.camera.getState().viewport.height, 844);
  assert.deepEqual(view(f.camera), before);
});

test('wheel and pan take over from a running animation without later snapping back', async t => {
  const f = fixture(t);
  const focusing = f.camera.focus(deskLayout.monitorQuad);
  f.tick(0); f.tick(200);
  const before = view(f.camera);
  f.viewport.send('wheel', { deltaY: -100, deltaMode: 0 });
  assert.equal(await focusing, false);
  assert.ok(f.camera.getState().zoom > before.zoom);
  const afterWheel = view(f.camera);
  f.tick(1000);
  assert.deepEqual(view(f.camera), afterWheel);
  const moving = f.camera.animateTo({ zoom: 4 });
  f.tick(1000); f.tick(1100);
  f.viewport.send('pointerdown');
  const panStart = view(f.camera);
  f.viewport.send('pointermove', { clientX: 850, clientY: 520 });
  f.viewport.send('pointerup', { clientX: 850, clientY: 520 });
  assert.equal(await moving, false);
  assert.ok(f.camera.getState().cx < panStart.cx && f.camera.getState().cy < panStart.cy);
  assert.equal(f.jobs.size, 0);
});

test('interactive screen gestures do not move the scene or interrupt its transition', async t => {
  const f = fixture(t);
  const focusing = f.camera.focus(deskLayout.monitorQuad, { duration: 100 });
  f.tick(0);
  const target = { closest: () => true };
  f.viewport.send('pointerdown', { target });
  f.viewport.send('wheel', { target, deltaY: 100, deltaMode: 0 });
  f.tick(100);
  assert.equal(await focusing, true);
});

test('reduced motion changes finish the animation, while resize, reset and destroy cancel it', async t => {
  let reduced = false;
  const f = fixture(t, { reducedMotion: () => reduced });
  const focusing = f.camera.focus(deskLayout.monitorQuad);
  f.tick(0); reduced = true; f.tick(10);
  assert.equal(await focusing, true);
  assert.equal(f.jobs.size, 0);
  reduced = false;
  const resizing = f.camera.restore();
  f.camera.resize();
  assert.equal(await resizing, false);
  const resetting = f.camera.focus(deskLayout.monitorQuad);
  f.camera.reset();
  assert.equal(await resetting, false);
  assert.equal(await f.camera.restore(), false);
  assert.deepEqual(view(f.camera), { cx: 800, cy: 500, zoom: 1 });
  const closing = f.camera.focus(deskLayout.monitorQuad);
  f.camera.destroy();
  assert.equal(await closing, false);
  assert.equal(await f.camera.focus(deskLayout.monitorQuad), false);
  assert.equal(f.jobs.size, 0);
});
