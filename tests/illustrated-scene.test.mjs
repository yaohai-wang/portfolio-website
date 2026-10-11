import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDS } from '../dist/content.js';
import { EMBROIDERY_ANCHORS, embroideryCamera, embroideryHitTargets, fitIllustration, createMotionController } from '../dist/illustrated-layout.js';

function clock() {
  let time = 0, handle = 0;
  const pending = new Map();
  return {
    now: () => time,
    requestFrame: callback => { pending.set(++handle, callback); return handle; },
    cancelFrame: id => pending.delete(id),
    tick(ms) { time += ms; const batch = [...pending.values()]; pending.clear(); batch.forEach(callback => callback(time)); },
    get pending() { return pending.size; },
  };
}

test('all existing stories have one in-image embroidery anchor', () => {
  assert.deepEqual(EMBROIDERY_ANCHORS.map(anchor => anchor.id), IDS);
  for (const anchor of EMBROIDERY_ANCHORS) {
    assert.ok(anchor.x > 0 && anchor.x < 1 && anchor.y > 0 && anchor.y < 1);
  }
});

test('portrait and landscape artwork fit within narrow and short viewports without cropping', () => {
  for (const [width, height] of [[390, 727], [1280, 608], [844, 340], [280, 480]]) {
    for (const ratio of [2 / 3, 1024 / 1536, 1, .48]) {
      const art = fitIllustration(width, height, ratio);
      assert.ok(art.width <= width && art.height <= height);
      assert.ok(Math.abs(art.width / art.height - ratio) < .00001);
    }
  }
});

test('every embroidery zoom puts the actual image anchor at the viewport center', () => {
  for (const [width, height] of [[390, 727], [1280, 608]]) {
    const art = fitIllustration(width, height);
    for (const anchor of EMBROIDERY_ANCHORS) {
      const target = embroideryCamera(anchor, art);
      assert.ok(Math.abs((anchor.x - .5) * art.width * target.scale + target.x) < .00001);
      assert.ok(Math.abs((anchor.y - .5) * art.height * target.scale + target.y) < .00001);
    }
  }
});

test('44px touch boxes cannot mask another embroidery, including adjacent travel and INTJ stitches', () => {
  for (const [width, height] of [[390, 727], [1280, 608], [844, 340], [280, 480]]) {
    const art = fitIllustration(width, height);
    const targets = embroideryHitTargets(EMBROIDERY_ANCHORS, art);
    for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
      assert.ok(Math.abs(targets[i].x - targets[j].x) >= 44 || Math.abs(targets[i].y - targets[j].y) >= 44, `${width}x${height}: ${targets[i].id} and ${targets[j].id} overlap`);
    }
    for (const target of targets) {
      assert.ok(target.x > 22 && target.x < art.width - 22);
      assert.ok(target.y > 22 && target.y < art.height - 22);
    }
  }
});

test('canceling a transition releases the awaited result and its scheduled frame', async () => {
  const timer = clock();
  const motion = createMotionController(timer);
  const values = [];
  const finished = motion.run(1000, value => values.push(value));
  timer.tick(400);
  motion.cancel();
  assert.equal(await finished, false);
  assert.equal(timer.pending, 0);
  timer.tick(1000);
  assert.deepEqual(values, [0, .4]);
});

test('a new navigation supersedes the previous animation, completing only the latest one', async () => {
  const timer = clock();
  const motion = createMotionController(timer);
  const first = motion.run(1000, () => {});
  timer.tick(300);
  const values = [];
  const second = motion.run(600, value => values.push(value));
  assert.equal(await first, false);
  timer.tick(600);
  assert.equal(await second, true);
  assert.deepEqual(values, [0, 1]);
  assert.equal(motion.running, false);
  assert.equal(timer.pending, 0);
});

test('reduced motion resolves immediately at the final state without requesting a frame', async () => {
  const timer = clock();
  const motion = createMotionController(timer);
  const values = [];
  assert.equal(await motion.run(0, value => values.push(value)), true);
  assert.deepEqual(values, [1]);
  assert.equal(timer.pending, 0);
});

test('turning on reduced motion during an approach finishes at the destination and releases the pending promise', async () => {
  const timer = clock();
  const motion = createMotionController(timer);
  const values = [];
  const result = motion.run(1200, value => values.push(value));
  timer.tick(400);
  motion.finish();
  assert.equal(await result, true);
  assert.equal(values.at(-1), 1);
  assert.equal(timer.pending, 0);
  assert.equal(motion.running, false);
});
