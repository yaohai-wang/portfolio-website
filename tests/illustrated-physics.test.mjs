import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENTRANCE_DURATION, ENTRANCE_FLIGHT, GREETING_DURATION, sampleEntrance, sampleGreeting } from '../dist/illustrated-physics.js';

const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);
const angularFields = ['armLiftLeft', 'armLiftRight', 'elbowLeft', 'elbowRight', 'wristLeft', 'wristRight', 'headTilt', 'torsoTilt', 'scarfLeft', 'scarfRight', 'coatLeft', 'coatRight'];

test('flight follows constant gravity with the specified apex and exact floor contacts', () => {
  const { takeoff, landing, apexHeight, gravity } = ENTRANCE_FLIGHT;
  const apex = (takeoff + landing) / 2;
  close(sampleEntrance(takeoff).rootY, 0);
  close(sampleEntrance(landing).rootY, 0);
  close(sampleEntrance(apex).rootY, apexHeight);
  close(sampleEntrance(apex).verticalVelocity, 0);
  const dt = .0001;
  for (let time = takeoff + .04; time < landing - .04; time += .04) {
    const before = sampleEntrance(time - dt), pose = sampleEntrance(time), after = sampleEntrance(time + dt);
    close((after.rootY - before.rootY) / (2 * dt), pose.verticalVelocity, 1e-7);
    close((after.verticalVelocity - before.verticalVelocity) / (2 * dt), -gravity, 1e-7);
    assert.equal(pose.grounded, false);
    assert.equal(pose.footContact, 0);
  }
});

test('entrance phases expose reach, pull, anticipation, flight, impact and settle in order', () => {
  const moments = [0, .5, 1.2, 2, 2.5, 3.2, 4, ENTRANCE_DURATION];
  assert.deepEqual(moments.map(time => sampleEntrance(time).phase), [
    'slit', 'reach', 'pull', 'anticipation', 'airborne', 'landing', 'settle', 'idle',
  ]);
  assert.equal(sampleEntrance(ENTRANCE_FLIGHT.takeoff - .001).grounded, true);
  assert.equal(sampleEntrance(ENTRANCE_FLIGHT.takeoff + .001).grounded, false);
  assert.equal(sampleEntrance(ENTRANCE_FLIGHT.landing - .001).grounded, false);
  assert.equal(sampleEntrance(ENTRANCE_FLIGHT.landing).grounded, true);
});

test('anticipation and landing absorb weight without putting the feet below the floor', () => {
  for (let time = 0; time <= ENTRANCE_DURATION; time += 1 / 240) {
    const pose = sampleEntrance(time);
    assert.ok(pose.rootY >= 0);
    assert.ok(pose.crouch >= 0 && pose.crouch <= 1);
    if (time < ENTRANCE_FLIGHT.takeoff || time >= ENTRANCE_FLIGHT.landing) {
      assert.equal(pose.rootY, 0);
      assert.equal(pose.grounded, true);
      assert.equal(pose.footContact, 1);
    }
  }
  assert.ok(sampleEntrance(2.025).crouch > .7);
  assert.equal(sampleEntrance(ENTRANCE_FLIGHT.takeoff).crouch, 0);
  assert.equal(sampleEntrance(ENTRANCE_FLIGHT.landing).crouch, 0);
  assert.equal(sampleEntrance(3.19).crouch, 1);
  assert.ok(sampleEntrance(3.54).crouch < .15);
});

test('opening, hand pull and reveal have coherent timing; the body never disappears again', () => {
  let revealed = 0;
  for (let time = 0; time <= ENTRANCE_DURATION; time += .01) {
    const pose = sampleEntrance(time);
    assert.ok(pose.reveal >= revealed - 1e-12);
    revealed = pose.reveal;
    for (const field of ['portalOpen', 'portalOpacity', 'handSpread', 'reveal', 'shadowOpacity']) assert.ok(pose[field] >= 0 && pose[field] <= 1, field);
  }
  assert.equal(sampleEntrance(0).reveal, 0);
  assert.equal(sampleEntrance(1.8).reveal, 1);
  assert.equal(sampleEntrance(1.8).portalOpen, 1);
  assert.equal(sampleEntrance(1.8).handSpread, 1);
  assert.equal(sampleEntrance(.8).armLiftLeft, -25);
  assert.equal(sampleEntrance(.8).armLiftRight, 25);
  assert.ok(sampleEntrance(1.8).armLiftLeft >= 43);
  assert.ok(sampleEntrance(1.8).armLiftRight <= -43);
  assert.equal(sampleEntrance(2.2).depthScale, .68);
  assert.equal(sampleEntrance(3.05).depthScale, 1);
  assert.equal(sampleEntrance(2.4).portalOpen, 1);
  assert.equal(sampleEntrance(3.5).portalOpacity, 0);
});

test('cloth has bounded follow-through after impact and settles to the original illustration', () => {
  const fields = ['scarfLeft', 'scarfRight', 'coatLeft', 'coatRight'];
  let impactPeak = 0, tailPeak = 0;
  for (let time = 0; time < ENTRANCE_DURATION; time += .005) {
    const pose = sampleEntrance(time);
    for (const field of fields) assert.ok(Math.abs(pose[field]) < 15, `${field}: ${pose[field]}`);
    if (time > 3.05 && time < 3.5) impactPeak = Math.max(impactPeak, ...fields.map(field => Math.abs(pose[field])));
    if (time > 4.5) tailPeak = Math.max(tailPeak, ...fields.map(field => Math.abs(pose[field])));
  }
  assert.ok(impactPeak > 5, 'impact has visible secondary motion');
  assert.ok(tailPeak < impactPeak * .025, 'secondary motion decays before settling');
  for (const field of angularFields) assert.equal(sampleEntrance(ENTRANCE_DURATION)[field], 0, field);
});

test('the shadow becomes lighter and smaller in the air and returns at foot contact', () => {
  const apex = sampleEntrance((ENTRANCE_FLIGHT.takeoff + ENTRANCE_FLIGHT.landing) / 2);
  const ground = sampleEntrance(ENTRANCE_FLIGHT.landing);
  assert.ok(apex.shadowScale < ground.shadowScale);
  assert.ok(apex.shadowOpacity < ground.shadowOpacity);
  close(ground.shadowScale, 1);
  close(ground.shadowOpacity, .24);
});

test('pose displacement is continuous across phase, joint and cloth impulse boundaries', () => {
  const keys = [0, .25, .34, .8, 1.78, 1.8, 2.025, 2.03, 2.2, 2.235, 2.3, 2.4, 2.42, 2.48, 2.63, 2.7, 2.76, 3.05, 3.075, 3.085, 3.19, 3.4, 3.48, 3.5, 3.54, 3.65, 3.74, 3.8, 3.9, 3.92, 4.18, 4.2, 4.7, 5.4];
  for (const time of keys) {
    const before = sampleEntrance(time - 1e-6), after = sampleEntrance(time + 1e-6);
    for (const field of [...angularFields, 'rootY', 'crouch', 'depthScale', 'reveal', 'portalOpen', 'portalOpacity', 'shadowOpacity', 'shadowScale']) {
      close(before[field], after[field], .001);
    }
  }
});

test('sampling is independent of refresh rate, frame skipping and call order', () => {
  const selected = [.8, 1.8, 2.625, 3.19, 4.7];
  const direct = selected.map(sampleEntrance);
  for (const hz of [30, 60, 120, 144]) {
    for (let time = 0; time < ENTRANCE_DURATION; time += 1 / hz) sampleEntrance(time);
    assert.deepEqual(selected.map(sampleEntrance), direct);
  }
  assert.deepEqual([...selected].reverse().map(sampleEntrance), [...direct].reverse());
});

test('greeting keeps both feet planted, waves the forearm, and returns to an exact neutral pose', () => {
  let minElbow = Infinity, maxElbow = -Infinity;
  for (let time = 0; time <= GREETING_DURATION; time += .01) {
    const pose = sampleGreeting(time);
    assert.equal(pose.rootY, 0);
    assert.equal(pose.grounded, true);
    assert.equal(pose.footContact, 1);
    assert.ok(pose.crouch <= .04);
    if (time > .85 && time < 1.6) {
      minElbow = Math.min(minElbow, pose.elbowRight);
      maxElbow = Math.max(maxElbow, pose.elbowRight);
    }
  }
  assert.ok(maxElbow - minElbow > 14, 'forearm makes a compact wave beside the face');
  close(sampleGreeting(1).armLiftRight, 10);
  assert.deepEqual(sampleGreeting(GREETING_DURATION), sampleEntrance(ENTRANCE_DURATION));
});

test('the actual right palm stays inside the mobile-safe envelope throughout raising, waving and lowering', () => {
  // Same neutral pivots as the authored image rig. At the palm, the elbow
  // deformation is fully applied, then the shoulder rotation moves both joints.
  function rotate(point, pivot, degrees) {
    const radians = degrees * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
    const x = point[0] - pivot[0], y = point[1] - pivot[1];
    return [pivot[0] + x * c - y * s, pivot[1] + x * s + y * c];
  }
  let left = Infinity, right = -Infinity, highest = Infinity, lowest = -Infinity;
  for (let time = 0; time <= GREETING_DURATION; time += 1 / 240) {
    const pose = sampleGreeting(time);
    const palm = rotate(rotate([733, 867], [730, 606], pose.elbowRight), [673, 392], pose.armLiftRight);
    assert.ok(palm[0] <= 890, `palm x=${palm[0]} at ${time}s`);
    assert.ok(palm[1] >= 250, `palm y=${palm[1]} at ${time}s`);
    if (time >= .82 && time <= 1.62) {
      left = Math.min(left, palm[0]); right = Math.max(right, palm[0]);
      highest = Math.min(highest, palm[1]); lowest = Math.max(lowest, palm[1]);
    }
  }
  assert.ok(left >= 825 && right <= 890, 'held wave stays beside the head');
  assert.ok(highest >= 350 && lowest <= 450, 'held wave stays at head height');
  assert.ok(right - left > 40, 'the compact gesture retains visible lateral motion');
});

test('out-of-range times clamp safely and every pose field stays finite', () => {
  assert.deepEqual(sampleEntrance(-1), sampleEntrance(0));
  assert.deepEqual(sampleEntrance(NaN), sampleEntrance(0));
  assert.deepEqual(sampleEntrance(Infinity), sampleEntrance(ENTRANCE_DURATION));
  assert.deepEqual(sampleGreeting(-Infinity), sampleGreeting(0));
  assert.deepEqual(sampleGreeting(20), sampleGreeting(GREETING_DURATION));
  for (const sampler of [sampleEntrance, sampleGreeting]) for (const time of [-1, 0, .34, .8, 1.8, 2.2, 2.63, 3.05, 5.4, 1e9]) {
    for (const [key, value] of Object.entries(sampler(time))) if (typeof value === 'number') assert.ok(Number.isFinite(value), key);
  }
});
