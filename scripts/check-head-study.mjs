import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from '../dist/vendor/three.module.js';
import { GLTFLoader } from '../dist/vendor/GLTFLoader.js';
import { cameraFit, viewDirection, expressionClip, CharacterStudy } from '../dist/character-study.js';

// This is a project-specific technical check, not Khronos certification or art QA.
const PROJECT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { 5120: [1, 'getInt8'], 5121: [1, 'getUint8'], 5122: [2, 'getInt16'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] };
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const REQUIRED_MORPHS = ['Blink_L', 'Blink_R', 'Smile_L', 'Smile_R', 'Look_Left', 'Look_Right'];
const SOURCE_URL = 'https://studio.blender.org/characters/snow/v4/';
const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const integer = (n, label, min = 0) => assert.ok(Number.isSafeInteger(n) && n >= min, `${label}: invalid integer ${n}`);

export function inspectHeadStructure(bytes) {
  assert.ok(bytes.length >= 28, 'GLB header is incomplete');
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'GLB magic');
  assert.equal(bytes.readUInt32LE(4), 2, 'GLB version');
  assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB declared length');
  const chunks = [];
  for (let offset = 12; offset < bytes.length;) {
    assert.ok(offset + 8 <= bytes.length, 'truncated chunk header');
    const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4);
    assert.equal(length % 4, 0, 'chunk alignment');
    assert.ok(offset + 8 + length <= bytes.length, 'chunk bounds');
    chunks.push({ type, data: bytes.subarray(offset + 8, offset + 8 + length) });
    offset += 8 + length;
  }
  assert.deepEqual(chunks.map(c => c.type), [0x4e4f534a, 0x004e4942], 'self-contained JSON + BIN');
  const json = JSON.parse(chunks[0].data.toString('utf8').trim()), binary = chunks[1].data;
  assert.equal(json.asset?.version, '2.0');
  assert.equal(json.buffers?.length, 1, 'one embedded binary buffer');
  assert.equal(json.buffers[0].uri, undefined, 'no external buffer');
  integer(json.buffers[0].byteLength, 'buffer length', 1);
  assert.ok(binary.length >= json.buffers[0].byteLength && binary.length - json.buffers[0].byteLength <= 3, 'BIN padding');
  const views = json.bufferViews ?? [];
  views.forEach((view, i) => {
    assert.equal(view.buffer, 0, `bufferView ${i} buffer`);
    integer(view.byteOffset ?? 0, `bufferView ${i} offset`); integer(view.byteLength, `bufferView ${i} length`, 1);
    assert.ok((view.byteOffset ?? 0) + view.byteLength <= json.buffers[0].byteLength, `bufferView ${i} bounds`);
    if (view.byteStride !== undefined) {
      integer(view.byteStride, `bufferView ${i} stride`, 4);
      assert.ok(view.byteStride <= 252 && view.byteStride % 4 === 0, `bufferView ${i} stride alignment`);
    }
  });
  const accessors = (json.accessors ?? []).map((a, index) => {
    const label = `accessor ${index}`;
    assert.ok(TYPES[a.componentType] && COMPONENTS[a.type], `${label} supported type`);
    if (a.normalized) assert.ok([5120, 5121, 5122, 5123].includes(a.componentType), `${label} normalizable integer type`);
    integer(a.count, `${label} count`, 1);
    const [size, method] = TYPES[a.componentType], components = COMPONENTS[a.type];
    // Matrix columns of 8/16-bit types have four-byte padding in glTF.
    const rows = a.type.startsWith('MAT') ? Number(a.type.slice(3)) : components;
    const columns = a.type.startsWith('MAT') ? rows : 1;
    const columnBytes = columns > 1 ? Math.ceil(rows * size / 4) * 4 : rows * size;
    const elementBytes = columns * columnBytes;
    const componentOffset = c => Math.floor(c / rows) * columnBytes + (c % rows) * size;
    let base = null, stride = elementBytes;
    const offset = a.byteOffset ?? 0;
    integer(offset, `${label} offset`); assert.equal(offset % size, 0, `${label} component alignment`);
    if (a.bufferView !== undefined) {
      const view = views[a.bufferView]; assert.ok(view, `${label} bufferView`);
      assert.equal(((view.byteOffset ?? 0) + offset) % size, 0, `${label} absolute alignment`);
      stride = view.byteStride ?? elementBytes;
      assert.ok(stride >= elementBytes && stride % size === 0, `${label} stride`);
      assert.ok(offset + (a.count - 1) * stride + elementBytes <= view.byteLength, `${label} bounds`);
      base = new DataView(binary.buffer, binary.byteOffset + (view.byteOffset ?? 0), view.byteLength);
    } else assert.ok(a.sparse, `${label} missing base data and sparse values`);
    const sparse = new Map();
    if (a.sparse) {
      const s = a.sparse; integer(s.count, `${label} sparse count`, 1); assert.ok(s.count <= a.count, `${label} sparse count bounds`);
      assert.ok([5121, 5123, 5125].includes(s.indices.componentType), `${label} sparse index type`);
      const iv = views[s.indices.bufferView], vv = views[s.values.bufferView]; assert.ok(iv && vv, `${label} sparse views`);
      assert.ok(iv.byteStride === undefined && vv.byteStride === undefined, `${label} tightly packed sparse views`);
      const [isize, imethod] = TYPES[s.indices.componentType], io = s.indices.byteOffset ?? 0, vo = s.values.byteOffset ?? 0;
      integer(io, `${label} sparse index offset`); integer(vo, `${label} sparse value offset`);
      assert.equal(((iv.byteOffset ?? 0) + io) % isize, 0, `${label} sparse index alignment`);
      assert.equal(((vv.byteOffset ?? 0) + vo) % size, 0, `${label} sparse value alignment`);
      assert.ok(io + s.count * isize <= iv.byteLength && vo + s.count * elementBytes <= vv.byteLength, `${label} sparse bounds`);
      const idata = new DataView(binary.buffer, binary.byteOffset + (iv.byteOffset ?? 0), iv.byteLength);
      const vdata = new DataView(binary.buffer, binary.byteOffset + (vv.byteOffset ?? 0), vv.byteLength);
      let previous = -1;
      for (let i = 0; i < s.count; i++) {
        const vertex = idata[imethod](io + i * isize, true);
        assert.ok(vertex > previous && vertex < a.count, `${label} ordered sparse index bounds`); previous = vertex;
        sparse.set(vertex, Array.from({ length: components }, (_, c) => vdata[method](vo + i * elementBytes + componentOffset(c), true)));
      }
    }
    const get = (i, c = 0) => sparse.get(i)?.[c] ?? (base ? base[method](offset + i * stride + componentOffset(c), true) : 0);
    const min = Array(components).fill(Infinity), max = Array(components).fill(-Infinity);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < components; c++) {
      const value = get(i, c); assert.ok(Number.isFinite(value), `${label} nonfinite value at ${i}/${c}`);
      min[c] = Math.min(min[c], value); max[c] = Math.max(max[c], value);
    }
    for (const key of ['min', 'max']) if (a[key]) {
      assert.equal(a[key].length, components, `${label} ${key} dimensions`);
      a[key].forEach((value, c) => assert.ok(Number.isFinite(value) && Math.abs(value - (key === 'min' ? min[c] : max[c])) <= 1e-5 * Math.max(1, Math.abs(value)), `${label} declared ${key}[${c}] differs from data`));
    }
    return { ...a, components, get, actualMin: min, actualMax: max };
  });
  let triangles = 0, vertices = 0, primitives = 0;
  const primitiveMorphs = [];
  for (const [mi, mesh] of (json.meshes ?? []).entries()) for (const [pi, primitive] of mesh.primitives.entries()) {
    const label = `${mesh.name ?? mi}/${pi}`, p = accessors[primitive.attributes.POSITION];
    assert.ok(p && p.type === 'VEC3' && p.componentType === 5126, `${label} float positions`);
    assert.equal(primitive.mode ?? 4, 4, `${label} triangle topology`);
    for (const [name, ai] of Object.entries(primitive.attributes)) assert.equal(accessors[ai]?.count, p.count, `${label} ${name} vertex count`);
    const indices = primitive.indices === undefined ? null : accessors[primitive.indices];
    if (primitive.indices !== undefined) assert.ok(indices, `${label} indices accessor exists`);
    if (indices) {
      assert.ok(indices.type === 'SCALAR' && [5121, 5123, 5125].includes(indices.componentType), `${label} indices type`);
      for (let i = 0; i < indices.count; i++) assert.ok(indices.get(i) < p.count, `${label} index out of bounds`);
    }
    const count = indices?.count ?? p.count; assert.equal(count % 3, 0, `${label} whole triangles`);
    triangles += count / 3; vertices += p.count; primitives++;
    assert.ok(primitive.material === undefined || json.materials?.[primitive.material], `${label} material`);
    for (const [ti, target] of (primitive.targets ?? []).entries()) {
      const name = mesh.extras?.targetNames?.[ti]; assert.ok(name, `${label} morph ${ti} has a name`);
      const position = accessors[target.POSITION]; assert.ok(position?.type === 'VEC3' && position.componentType === 5126, `${label}/${name} position delta`);
      for (const [semantic, ai] of Object.entries(target)) assert.equal(accessors[ai]?.count, p.count, `${label}/${name} ${semantic} vertex count`);
      let nonzeroVertices = 0, maxDisplacement = 0;
      for (let i = 0; i < p.count; i++) {
        const distance = Math.hypot(position.get(i, 0), position.get(i, 1), position.get(i, 2));
        if (distance > 1e-8) nonzeroVertices++;
        maxDisplacement = Math.max(maxDisplacement, distance);
      }
      primitiveMorphs.push({ meshIndex: mi, mesh: mesh.name ?? mi, primitive: pi, name, nonzeroVertices, maxDisplacement });
    }
  }
  assert.ok(triangles > 0 && vertices > 0, 'nonempty geometry');
  // A material split may create a primitive outside this morph's affected area.
  // The named target must deform its mesh, not every material subset of that mesh.
  const groups = new Map();
  for (const target of primitiveMorphs) {
    const key = `${target.meshIndex}/${target.name}`;
    if (!groups.has(key)) groups.set(key, { mesh: target.mesh, name: target.name, nonzeroVertices: 0, maxDisplacement: 0, primitives: [] });
    const group = groups.get(key);
    group.nonzeroVertices += target.nonzeroVertices;
    group.maxDisplacement = Math.max(group.maxDisplacement, target.maxDisplacement);
    group.primitives.push({ primitive: target.primitive, nonzeroVertices: target.nonzeroVertices });
  }
  const morphs = [...groups.values()];
  for (const morph of morphs) assert.ok(morph.nonzeroVertices > 0, `${morph.mesh}/${morph.name} is an entirely zero morph across all material primitives`);
  for (const name of REQUIRED_MORPHS) assert.ok(morphs.some(m => m.name === name), `required morph ${name}`);
  const parents = new Map(), nodes = json.nodes ?? [];
  nodes.forEach((node, i) => {
    for (const key of ['translation', 'rotation', 'scale', 'matrix', 'weights']) for (const value of node[key] ?? []) assert.ok(Number.isFinite(value), `node ${i} finite ${key}`);
    for (const child of node.children ?? []) { assert.ok(nodes[child], `node ${i} child`); assert.ok(!parents.has(child), `node ${child} has multiple parents`); parents.set(child, i); }
    if (node.mesh !== undefined) assert.ok(json.meshes[node.mesh], `node ${i} mesh`);
  });
  nodes.forEach((_, i) => { const seen = new Set(); for (let n = i; n !== undefined; n = parents.get(n)) { assert.ok(!seen.has(n), 'node hierarchy cycle'); seen.add(n); } });
  for (const scene of json.scenes ?? []) for (const index of scene.nodes ?? []) assert.ok(nodes[index], 'scene root index');
  for (const [ai, animation] of (json.animations ?? []).entries()) for (const channel of animation.channels ?? []) {
    const label = `animation ${ai}`, sampler = animation.samplers?.[channel.sampler], node = nodes[channel.target?.node];
    assert.ok(sampler && node, `${label} sampler and target node`);
    assert.ok(['translation', 'rotation', 'scale', 'weights'].includes(channel.target.path), `${label} supported target path`);
    const input = accessors[sampler.input], output = accessors[sampler.output];
    assert.ok(input?.type === 'SCALAR' && input.componentType === 5126 && output?.componentType === 5126, `${label} float input/output`);
    let previous = -Infinity;
    for (let i = 0; i < input.count; i++) { const time = input.get(i); assert.ok(time >= 0 && time > previous, `${label} increasing nonnegative times`); previous = time; }
    const interpolation = sampler.interpolation ?? 'LINEAR';
    assert.ok(['LINEAR', 'STEP', 'CUBICSPLINE'].includes(interpolation), `${label} interpolation`);
    const multiplier = interpolation === 'CUBICSPLINE' ? 3 : 1;
    if (channel.target.path === 'weights') {
      const targets = json.meshes[node.mesh]?.primitives[0]?.targets?.length;
      assert.ok(targets, `${label} morph target count`);
      assert.equal(output.type, 'SCALAR', `${label} morph weights output`);
      assert.equal(output.count, input.count * targets * multiplier, `${label} morph keyframe count`);
    } else {
      assert.equal(output.type, channel.target.path === 'rotation' ? 'VEC4' : 'VEC3', `${label} transform output`);
      assert.equal(output.count, input.count * multiplier, `${label} transform keyframe count`);
    }
  }
  for (const texture of json.textures ?? []) assert.ok(json.images?.[texture.source], 'texture image reference');
  const attributed = nodes.filter(n => n.extras?.source_object || n.extras?.source_asset);
  assert.ok(attributed.length, 'Snow attribution extras are missing');
  for (const node of attributed) {
    assert.equal(node.extras.source_asset, SOURCE_URL, `${node.name} source URL`);
    assert.equal(node.extras.source_license, LICENSE_URL, `${node.name} license URL`);
    assert.match(node.extras.source_credit ?? '', /Blender Foundation/, `${node.name} author credit`);
  }
  assert.ok(json.scenes?.some(s => typeof s.extras?.status === 'string' && s.extras.status.length), 'scene status extras are missing');
  return { json, binary, accessors, statistics: { accessors: accessors.length, bufferViews: views.length, meshes: json.meshes.length, uniquePrimitives: primitives, uniqueTriangles: triangles, uniqueVertices: vertices, morphs, source: { asset: SOURCE_URL, license: LICENSE_URL, attributedObjects: attributed.map(n => ({ name: n.name, ...n.extras })), sceneExtras: json.scenes.map(s => s.extras ?? null) } } };
}

function canvasDependency() {
  const require = createRequire(import.meta.url);
  for (const candidate of [process.env.CHARACTER_CANVAS_MODULE, '@napi-rs/canvas', join(dirname(process.execPath), '../node_modules/@napi-rs/canvas')].filter(Boolean)) {
    try { return require(candidate); } catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
  }
  throw new Error('Use the bundled Node runtime, install @napi-rs/canvas, or set CHARACTER_CANVAS_MODULE to its local module path.');
}

export async function checkHeadStudy(bytes, { maxTotalMiB = null, canvasAPI = canvasDependency() } = {}) {
  assert.equal(THREE.REVISION, '180', 'same Three revision as the review page');
  const { json, binary, statistics } = inspectHeadStructure(bytes);
  const images = [];
  for (const [index, image] of (json.images ?? []).entries()) {
    assert.equal(image.uri, undefined, 'embedded images only');
    const view = json.bufferViews[image.bufferView]; assert.ok(view, `image ${index} bufferView`);
    const data = binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const decoded = await canvasAPI.loadImage(data); assert.ok(decoded.width > 0 && decoded.height > 0, `image ${index} dimensions`);
    const canvas = canvasAPI.createCanvas(decoded.width, decoded.height), ctx = canvas.getContext('2d'); ctx.drawImage(decoded, 0, 0);
    const pixels = ctx.getImageData(0, 0, decoded.width, decoded.height).data;
    let visiblePixels = 0, coloredPixels = 0;
    for (let i = 0; i < pixels.length; i += 4) { if (pixels[i + 3]) visiblePixels++; if (pixels[i] || pixels[i + 1] || pixels[i + 2]) coloredPixels++; }
    assert.ok(visiblePixels && coloredPixels, `image ${index} is empty`);
    images.push({ name: image.name ?? index, bytes: view.byteLength, width: decoded.width, height: decoded.height, visiblePixels, pixelSHA256: createHash('sha256').update(pixels).digest('hex') });
  }
  const previous = { self: globalThis.self, createImageBitmap: globalThis.createImageBitmap };
  let gltf;
  try {
    globalThis.self = globalThis;
    globalThis.createImageBitmap = async blob => canvasAPI.loadImage(Buffer.from(await blob.arrayBuffer()));
    gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
  const names = gltf.animations.flatMap(clip => clip.tracks.map(track => track.name));
  assert.ok(names.length, 'animation tracks exist');
  assert.equal(new Set(names).size, names.length, 'exported animation bindings must not conflict');
  const clip = expressionClip(gltf.animations); assert.equal(clip.tracks.length, names.length, 'all exported tracks participate in the review animation');
  const button = () => ({ setAttribute(key, value) { this[key] = value; } });
  const study = Object.create(CharacterStudy.prototype);
  Object.assign(study, { ready: true, contextLost: false, playing: false, glassesVisible: true, glasses: [], morphs: [], expressionTime: 0, requestFrame() {}, model: gltf.scene, clip, ui: { glasses: button(), expression: button(), mount: { dataset: {} } } });
  let renderedMeshes = 0, renderedTriangles = 0;
  gltf.scene.traverse(object => {
    if (object.isMesh) { renderedMeshes++; renderedTriangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3; }
    if (object.name.startsWith('Glasses_')) study.glasses.push({ object, visible: object.visible });
    for (const [name, index] of Object.entries(object.morphTargetDictionary ?? {})) if (REQUIRED_MORPHS.includes(name)) study.morphs.push({ object, name, index, baseline: object.morphTargetInfluences[index] });
  });
  for (const name of REQUIRED_MORPHS) assert.ok(study.morphs.some(morph => morph.name === name), `GLTFLoader retained required morph ${name}`);
  assert.ok(study.glasses.length, 'independent Glasses_ objects exist');
  study.mixer = new THREE.AnimationMixer(gltf.scene); study.action = study.mixer.clipAction(clip).play(); study.toggleExpression();
  const ranges = Object.fromEntries(REQUIRED_MORPHS.map(name => [name, { min: Infinity, max: -Infinity }]));
  for (let time = 0; time < clip.duration; time += 1 / 60) {
    study.mixer.update(1 / 60);
    for (const morph of study.morphs) {
      const value = morph.object.morphTargetInfluences[morph.index]; assert.ok(Number.isFinite(value), `finite animated ${morph.name}`);
      ranges[morph.name].min = Math.min(ranges[morph.name].min, value); ranges[morph.name].max = Math.max(ranges[morph.name].max, value);
    }
  }
  for (const name of REQUIRED_MORPHS) assert.ok(ranges[name].max - ranges[name].min > 1e-4, `${name} actually animates`);
  study.toggleGlasses(); assert.equal(study.playing, true); study.toggleExpression(); assert.equal(study.playing, false);
  study.neutralExpression(); assert.ok(study.morphs.every(m => m.object.morphTargetInfluences[m.index] === 0), 'all neutral morphs are zero');
  const neutralWeights = Object.fromEntries(REQUIRED_MORPHS.map(name => [name, study.morphs.filter(m => m.name === name).map(m => m.object.morphTargetInfluences[m.index])]));
  assert.ok(study.glasses.every(g => !g.object.visible), 'neutral does not restore glasses');
  study.toggleExpression(); study.mixer.update(clip.duration / 3); assert.ok(study.morphs.some(m => m.object.morphTargetInfluences[m.index] !== 0), 'animation resumes after neutral');
  const resumedGazeMax = { Look_Left: 0, Look_Right: 0 };
  for (let time = 0; time < clip.duration; time += 1 / 60) {
    study.mixer.update(1 / 60);
    for (const morph of study.morphs) if (Object.hasOwn(resumedGazeMax, morph.name)) resumedGazeMax[morph.name] = Math.max(resumedGazeMax[morph.name], morph.object.morphTargetInfluences[morph.index]);
  }
  for (const name of Object.keys(resumedGazeMax)) assert.ok(resumedGazeMax[name] > 1e-4, `${name} resumes after neutral`);
  assert.ok(study.glasses.every(g => !g.object.visible), 'resume does not restore glasses'); study.neutralExpression();
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene, true), size = box.getSize(new THREE.Vector3());
  assert.ok(!box.isEmpty() && [...box.min, ...box.max].every(Number.isFinite), 'finite world geometry bounds');
  assert.ok(size.length() > 0.05 && size.length() < 10, 'head study scale must remain within 0.05–10 metres');
  let projectionChecks = 0;
  for (const aspect of [0.5, 390 / 540, 1, 1280 / 720, 3]) for (const direction of [...['front', 'quarter', 'side'].map(viewDirection), new THREE.Vector3(-0.5, 0.4, -1), new THREE.Vector3(0.08, 0.9968, 0)]) {
    const fit = cameraFit(box, aspect, 35, direction), camera = new THREE.PerspectiveCamera(35, aspect, 0.001, 100);
    camera.position.copy(fit.center).addScaledVector(direction.clone().normalize(), fit.distance); camera.lookAt(fit.center); camera.updateMatrixWorld(true);
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = new THREE.Vector3(x, y, z).project(camera); assert.ok(Math.abs(p.x) <= 0.900001 && Math.abs(p.y) <= 0.900001, 'camera fit stays inside 90% viewport'); projectionChecks++;
    }
  }
  const budgetFiles = ['character-study.html', 'character-study.css', 'character-study.js', 'favicon.svg', 'vendor/three.module.js', 'vendor/three.core.js', 'vendor/GLTFLoader.js', 'vendor/BufferGeometryUtils.js', 'vendor/OrbitControls.js', 'vendor/RoomEnvironment.js'];
  const resources = await Promise.all(budgetFiles.map(async path => ({ path, bytes: (await stat(join(PROJECT, 'dist', path))).size })));
  const totalBytes = bytes.length + resources.reduce((total, file) => total + file.bytes, 0);
  if (maxTotalMiB !== null) { assert.ok(Number.isFinite(maxTotalMiB) && maxTotalMiB > 0, 'positive max-total-mib'); assert.ok(totalBytes <= maxTotalMiB * 1048576, 'configured first-load asset budget exceeded'); }
  return {
    result: 'PASS', timestamp: new Date().toISOString(), scope: 'Non-UI structural, decoded-image and Three animation/controller logic checks. Not art, likeness, browser, phone, FPS or Khronos validation.',
    asset: { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), generator: json.asset.generator, ...statistics, sceneMeshInstances: renderedMeshes, sceneTriangles: renderedTriangles, bounds: { min: box.min.toArray(), max: box.max.toArray(), size: size.toArray() }, images },
    animation: { sourceClips: gltf.animations.map(c => c.name), mergedTracks: clip.tracks.length, durationSeconds: clip.duration, requiredMorphs: REQUIRED_MORPHS, morphBindings: study.morphs.length, sampledRanges: ranges, neutralWeights, resumedGazeMax, neutralAllZero: true, pauseResume: true, glassesIndependent: true },
    camera: { projectionChecks, viewportsAreMathOnly: true },
    firstLoadBudget: { modelBytes: bytes.length, resources, totalBytes, totalMiB: totalBytes / 1048576, configuredMaxTotalMiB: maxTotalMiB, note: 'Uncompressed cold-load file sizes, without HTTP headers. Network timing, GPU/decoded texture memory and first-frame performance are not measured. No default limit is set; reported sizes do not imply performance acceptance.' },
    notVerified: ['Browser WebGL rendering and material appearance', 'Mobile layout and real-device gestures', 'Context-loss recovery/disposal', 'Art quality, likeness and expression quality'],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.includes('--help')) {
      console.log('Usage: node scripts/check-head-study.mjs [asset.glb] [--json] [--max-total-mib=NUMBER]\nDefault asset: dist/assets/character/head-study.glb\nRequires @napi-rs/canvas (bundled runtime or CHARACTER_CANVAS_MODULE). No browser is used.');
    } else {
      const unknown = args.filter(a => a.startsWith('--') && a !== '--json' && !a.startsWith('--max-total-mib=')); assert.equal(unknown.length, 0, `Unknown options: ${unknown.join(', ')}`);
      const positional = args.filter(a => !a.startsWith('--')); assert.ok(positional.length <= 1, 'Only one asset path may be supplied');
      const filename = positional.length ? resolve(positional[0]) : join(PROJECT, 'dist/assets/character/head-study.glb');
      const maximum = args.find(a => a.startsWith('--max-total-mib='));
      const report = await checkHeadStudy(await readFile(filename), { maxTotalMiB: maximum ? Number(maximum.split('=')[1]) : null });
      report.asset.path = relative(PROJECT, filename);
      if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(`head-study: PASS — ${report.asset.sceneTriangles.toLocaleString('en-US')} scene triangles, ${report.asset.morphs.length} nonzero morphs, ${report.animation.mergedTracks} merged tracks, ${report.asset.images.length} decoded images`);
        console.log(`SHA-256: ${report.asset.sha256}\nFirst-load files: ${report.firstLoadBudget.totalMiB.toFixed(2)} MiB uncompressed; configured limit: ${report.firstLoadBudget.configuredMaxTotalMiB ?? 'none'}.`);
        console.log('Technical check only. Art, likeness, browser and real-device acceptance remain unverified. Use --json for full bounds, morph ranges, attribution and budget.');
      }
    }
  } catch (error) { console.error(`head-study: FAIL — ${error.message}`); process.exitCode = 1; }
}
