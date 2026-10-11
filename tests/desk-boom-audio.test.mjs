import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOM_DURATION, BOOM_BEAT_GAP, synthesizeBoomBoom, createBoomSound } from '../dist/desk-boom-audio.js';

function rms(pcm, start, end, sampleRate) {
  const values = pcm.subarray(Math.round(start * sampleRate), Math.round(end * sampleRate));
  return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);
}

test('original two-beat waveform has bounded volume, finite samples, and a silent finish', () => {
  for (const sampleRate of [22050, 44100, 48000]) {
    const pcm = synthesizeBoomBoom(sampleRate);
    assert.equal(pcm.length, Math.ceil(BOOM_DURATION * sampleRate));
    assert.ok(pcm.every(Number.isFinite));
    assert.ok(pcm.every(value => Math.abs(value) <= 0.561));
    assert.equal(pcm[0], 0);
    assert.equal(pcm.at(-1), 0);
    assert.ok(rms(pcm, 0.008, 0.05, sampleRate) > 0.1);
    assert.ok(rms(pcm, BOOM_BEAT_GAP + 0.008, BOOM_BEAT_GAP + 0.05, sampleRate) > 0.1);
    assert.ok(rms(pcm, 0.19, 0.23, sampleRate) > rms(pcm, 0.13, 0.17, sampleRate) * 2);
    assert.ok(rms(pcm, 0.68, 0.74, sampleRate) < 0.001);
  }
});

function fakeAudio({ suspended = false, rejectResume = false, deferResume = false } = {}) {
  const instances = [];
  class Context {
    constructor() {
      this.state = suspended ? 'suspended' : 'running';
      this.sampleRate = 44100;
      this.currentTime = 0;
      this.sources = [];
      this.destination = {};
      instances.push(this);
    }
    createGain() { return this.gain = { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    createBuffer(channels, length, sampleRate) { return { channels, length, sampleRate, copyToChannel() {} }; }
    createBufferSource() {
      const source = { started: 0, stopped: 0, connect() {}, disconnect() {}, start() { this.started += 1; }, stop() { this.stopped += 1; } };
      this.sources.push(source);
      return source;
    }
    resume() {
      this.resumeCalled = true;
      if (rejectResume) return Promise.reject(new Error('Blocked'));
      if (deferResume) return new Promise(resolve => { this.finishResume = () => { this.state = 'running'; resolve(); }; });
      this.state = 'running';
      return Promise.resolve();
    }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  return { Context, instances };
}

test('sound is lazy, resumes inside play, and repeated clicks replace the preceding hit', async () => {
  const { Context, instances } = fakeAudio({ suspended: true });
  const sound = createBoomSound({ AudioContext: Context });
  assert.equal(instances.length, 0);
  const playing = sound.play();
  assert.equal(instances[0].resumeCalled, true);
  assert.equal(await playing, true);
  assert.equal(instances[0].sources[0].started, 1);
  assert.equal(await sound.play(), true);
  assert.equal(instances[0].sources[0].stopped, 1);
  assert.equal(instances[0].sources[1].started, 1);
  assert.equal(instances.length, 1);
  sound.dispose();
  assert.equal(await sound.play(), false);
  assert.equal(instances[0].state, 'closed');
});

test('muting immediately stops audio and unmuting never starts playback', async () => {
  const { Context, instances } = fakeAudio();
  const sound = createBoomSound({ AudioContext: Context });
  await sound.play();
  sound.setMuted(true);
  assert.equal(instances[0].gain.gain.value, 0);
  assert.equal(instances[0].sources[0].stopped, 1);
  assert.equal(await sound.play(), false);
  sound.setMuted(false);
  assert.equal(instances[0].sources.length, 1);
  assert.equal(await sound.play(), true);
});

test('a pending audio unlock cannot play after the user mutes or disposes', async () => {
  for (const action of ['setMuted', 'dispose']) {
    const { Context, instances } = fakeAudio({ suspended: true, deferResume: true });
    const sound = createBoomSound({ AudioContext: Context });
    const pending = sound.play();
    sound[action](true);
    instances[0].finishResume();
    assert.equal(await pending, false);
    assert.equal(instances[0].sources.length, 0);
  }
});

test('a delayed first unlock does not add a second sound after a newer click', async () => {
  const { Context, instances } = fakeAudio({ suspended: true, deferResume: true });
  const sound = createBoomSound({ AudioContext: Context });
  const first = sound.play();
  const unlockFirst = instances[0].finishResume;
  const second = sound.play();
  instances[0].finishResume();
  assert.equal(await second, true);
  unlockFirst();
  assert.equal(await first, false);
  assert.equal(instances[0].sources.length, 1);
});

test('unsupported and blocked audio quietly reports failure', async () => {
  assert.equal(await createBoomSound({ AudioContext: null }).play(), false);
  const { Context } = fakeAudio({ suspended: true, rejectResume: true });
  assert.equal(await createBoomSound({ AudioContext: Context }).play(), false);
  assert.equal(await createBoomSound({ AudioContext: class { constructor() { throw new Error('Unavailable'); } } }).play(), false);
});
