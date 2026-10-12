import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';

// Decode the actual committed mask, not a fixture. An RGB luminance-only PNG
// looks correct in Chromium but hides the whole new desk in affected Safari.
function rgbaPNG(bytes) {
  assert.deepEqual(bytes.subarray(0, 8), Buffer.from([137,80,78,71,13,10,26,10]));
  let width, height;
  const chunks = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert.equal(data[8], 8, '8-bit mask');
      assert.equal(data[9], 6, 'mask must contain real RGBA transparency');
      assert.equal(data[12], 0, 'non-interlaced mask');
    }
    if (type === 'IDAT') chunks.push(data);
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  assert.equal(raw.length, (stride + 1) * height);
  const pixels = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    assert.ok(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const left = x >= 4 ? pixels[i - 4] : 0;
      const up = y ? pixels[i - stride] : 0;
      const diagonal = y && x >= 4 ? pixels[i - stride - 4] : 0;
      const predictor = [0, left, up, Math.floor((left + up) / 2), paeth(left, up, diagonal)][filter];
      pixels[i] = (raw[y * (stride + 1) + 1 + x] + predictor) & 255;
    }
  }
  return {width, height, pixels};
}

test('window artwork has opaque exterior and transparent desk/shelf coverage without luminance support', async () => {
  const mask = rgbaPNG(await readFile(new URL('../dist/assets/desk-current/window-alpha.png', import.meta.url)));
  assert.deepEqual([mask.width, mask.height], [1600, 1000]);
  const at = (x, y) => [...mask.pixels.subarray((y * mask.width + x) * 4, (y * mask.width + x) * 4 + 4)];
  assert.deepEqual(at(50, 300), [255, 255, 255, 255], 'keep original window view');
  // Sample the visible centers in the approved current 1600 x 1000 scene,
  // including the board and phone that replaced the old laptop arrangement.
  for (const [name, x, y] of [
    ['main monitor',831,417], ['weather clock',567,753], ['shelf',1100,200],
    ['portfolio board',244,630], ['health phone',521,574], ['news display',1142,401],
    ['camera',1084,672],
  ]) {
    assert.deepEqual(at(x, y), [255, 255, 255, 0], `do not overlay the ${name}`);
  }
  let antialiased = false;
  for (let i = 3; i < mask.pixels.length; i += 4) {
    if (mask.pixels[i] > 0 && mask.pixels[i] < 255) { antialiased = true; break; }
  }
  assert.ok(antialiased, 'preserve smooth geometric edges');
});
