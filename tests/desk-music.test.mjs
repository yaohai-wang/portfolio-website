import test from 'node:test';
import assert from 'node:assert/strict';
import { createMusicPlayer, cleanTracks } from '../dist/desk-music-player.js';
import { buildMusicSnapshot, updateMusic } from '../scripts/update-desk-music.mjs';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

function fixture(t, count = 7, timeoutMs = 10000) {
  const audios = [];
  class FakeAudio extends EventTarget {
    currentTime = 0; duration = 120; paused = true;
    play() { this.paused = false; return this.reject ? Promise.reject(this.reject) : Promise.resolve(); }
    pause() { this.paused = true; this.emit('pause'); }
    emit(name) { this.dispatchEvent(new Event(name)); }
    removeAttribute() {} load() {}
  }
  const player = createMusicPlayer({ createAudio() { const a = new FakeAudio(); audios.push(a); return a; }, timeoutMs });
  player.load(Array.from({ length: count }, (_, i) => ({ id: String(i + 1), title: `Test ${i}`, duration: 120 })));
  t.after(() => player.destroy());
  return { player, audios };
}
const flush = () => new Promise(resolve => setImmediate(resolve));
test('superseded audio events cannot skip, pause or alter the new track', async t => {
  const { player, audios } = fixture(t); player.play(0); await flush(); player.play(1); await flush();
  audios[1].emit('playing'); audios[0].emit('error'); audios[0].emit('ended'); audios[0].currentTime = 80; audios[0].emit('timeupdate');
  assert.equal(player.state.index, 1); assert.equal(player.state.status, 'playing'); assert.equal(player.state.time, 0);
});
test('pause during an outstanding play request prevents its later rejection from advancing', async t => {
  const { player, audios } = fixture(t); player.play(); audios[0].play = () => new Promise((_, reject) => { audios[0].rejectLater = reject; });
  await flush(); player.pause(); audios[0].rejectLater(new Error('late error')); await flush();
  assert.equal(player.state.status, 'paused'); assert.equal(audios.length, 1);
});
test('failures stop at five and explicit retry clears dead tracks', async t => {
  const { player, audios } = fixture(t); player.play();
  for (let i = 0; i < 5; i++) { await flush(); audios[i].emit('error'); }
  assert.equal(player.state.status, 'blocked'); assert.equal(audios.length, 5); assert.equal(player.state.dead.length, 5);
  player.retry(); assert.equal(player.state.dead.length, 0); assert.equal(player.state.status, 'loading');
});
test('browser autoplay denial requires user action and does not mark a track dead', async t => {
  const { player, audios } = fixture(t); player.play(); audios[0].reject = { name: 'NotAllowedError' }; await flush();
  assert.equal(player.state.status, 'restricted'); assert.deepEqual(player.state.dead, []);
});
test('timeout advances once even if the same audio later sends error', async t => {
  const { player, audios } = fixture(t, 2, 15); player.play(); await new Promise(r => setTimeout(r, 22));
  audios[0].emit('error'); assert.equal(player.state.index, 1); assert.equal(player.state.skipped, 1);
});
test('pause/resume retains seek point and volume; single repeat and no repeat respect the queue', async t => {
  const { player, audios } = fixture(t, 2); player.setVolume(.3); player.play(1); await flush(); audios[0].emit('playing');
  audios[0].currentTime = 40; audios[0].emit('timeupdate'); player.pause(); player.toggle(); await flush(); audios[1].emit('loadedmetadata');
  assert.equal(audios[1].currentTime, 40); assert.equal(audios[1].volume, .3);
  player.setRepeat('one'); audios[1].emit('ended'); assert.equal(player.state.index, 1);
  player.setRepeat('off'); audios[2].emit('ended'); assert.equal(player.state.status, 'ended');
});
test('metadata normalization removes unsafe images, invalid IDs and duplicates', () => {
  const tracks = cleanTracks([{ id: '1', title: 'A', cover: 'javascript:alert(1)' }, { id: '1', title: 'duplicate' }, { id: 'javascript:x', title: 'bad' }]);
  assert.equal(tracks.length, 1); assert.equal(tracks[0].cover, '');
});
test('sync preserves order and filters restricted/missing metadata without inventing songs', () => {
  const playlist = { id: '6982499922', name: 'はなび', trackIds: [{ id: 3 }, { id: 1 }, { id: 2 }, { id: 4 }] };
  const songs = [{ id: 1, name: 'A', fee: 0 }, { id: 2, name: 'B', fee: 1 }, { id: 3, name: 'C', fee: 8 }, { id: 4, name: 'D', fee: 0, noCopyrightRcmd: {} }];
  assert.deepEqual(buildMusicSnapshot(playlist, songs).tracks.map(t => t.id), ['3', '1']);
});
test('failed metadata refresh preserves the previous snapshot byte for byte', async () => {
  const dir = await mkdtemp(`${tmpdir()}/kai-music-`), output = pathToFileURL(`${dir}/music.json`);
  try { await writeFile(output, 'verified snapshot'); await assert.rejects(updateMusic({ output, fetcher: async () => ({ ok: true, json: async () => ({ code: 401 }) }) }), /401/); assert.equal(await readFile(output, 'utf8'), 'verified snapshot'); }
  finally { await rm(dir, { recursive: true, force: true }); }
});
