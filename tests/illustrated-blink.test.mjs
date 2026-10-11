import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlinkController } from '../dist/illustrated-blink.js';

function fixture() {
  let now = 0, id = 0;
  const jobs = new Map(), frames = [];
  const controller = createBlinkController({
    random: () => .5,
    setTimer(callback, delay) { const next = ++id; jobs.set(next, { at: now + delay, callback }); return next; },
    clearTimer(timer) { jobs.delete(timer); },
    onChange(closed, duration) { frames.push({ closed, duration }); },
  });
  return {
    controller, frames, jobs,
    advance(duration) {
      const until = now + duration;
      while (true) {
        const next = [...jobs].filter(([, job]) => job.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at; jobs.delete(next[0]); next[1].callback();
      }
      now = until;
    },
  };
}

test('repeated idle updates do not stack timers or postpone a natural blink', () => {
  const f = fixture();
  f.controller.setActive(true);
  f.advance(2400);
  f.controller.setActive(true);
  assert.equal(f.jobs.size, 1);
  f.advance(2500);
  assert.equal(f.frames.at(-1).closed, true);
  f.advance(110);
  assert.equal(f.frames.at(-1).closed, false);
  f.advance(85);
  assert.equal(f.jobs.size, 1);
});

test('suspending during a blink immediately opens eyes and cancels all follow-up work', () => {
  const f = fixture();
  f.controller.setActive(true);
  f.advance(4900);
  assert.equal(f.frames.at(-1).closed, true);
  f.controller.setActive(false);
  assert.deepEqual(f.frames.at(-1), { closed: false, duration: 0 });
  assert.equal(f.jobs.size, 0);
  const count = f.frames.length;
  f.advance(20000);
  assert.equal(f.frames.length, count);
});

test('resuming waits for a fresh idle interval instead of replaying a stale blink', () => {
  const f = fixture();
  f.controller.setActive(true);
  f.advance(4800);
  f.controller.setActive(false);
  f.advance(10000);
  f.controller.setActive(true);
  f.advance(100);
  assert.equal(f.frames.at(-1).closed, false);
  f.advance(4800);
  assert.equal(f.frames.at(-1).closed, true);
});

test('disposing opens eyes and cannot be restarted by a late load event', () => {
  const f = fixture();
  f.controller.setActive(true);
  f.advance(4900);
  f.controller.dispose();
  assert.deepEqual(f.frames.at(-1), { closed: false, duration: 0 });
  f.controller.setActive(true);
  f.advance(20000);
  assert.equal(f.jobs.size, 0);
  assert.equal(f.frames.at(-1).closed, false);
});
