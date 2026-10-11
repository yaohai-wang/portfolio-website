import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const TYPES = { 5120: [1, 'getInt8'], 5121: [1, 'getUint8'], 5122: [2, 'getInt16'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] };
const close = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, label);
  actual.forEach((v, i) => assert.ok(Number.isFinite(v) && Math.abs(v - expected[i]) < 1e-5, `${label}[${i}]`));
};

// Structural and source-parity verification. This is not the Khronos validator.
export async function validateCharacterGLB(bytes, expected, canvasAPI) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'GLB magic');
  assert.equal(bytes.readUInt32LE(4), 2, 'GLB version');
  assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB length');
  const chunks = [];
  for (let offset = 12; offset < bytes.length;) {
    const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4);
    assert.equal(length % 4, 0, '4-byte chunk alignment');
    assert.ok(offset + 8 + length <= bytes.length, 'chunk bounds');
    chunks.push({ type, bytes: bytes.subarray(offset + 8, offset + 8 + length) });
    offset += 8 + length;
  }
  assert.deepEqual(chunks.map(c => c.type), [0x4e4f534a, 0x004e4942], 'JSON then BIN');
  const json = JSON.parse(chunks[0].bytes.toString('utf8').trim());
  const binary = chunks[1].bytes;
  assert.equal(json.asset.version, '2.0');
  assert.equal(json.buffers.length, 1);
  assert.equal(json.buffers[0].uri, undefined, 'self-contained binary');
  assert.ok(binary.length >= json.buffers[0].byteLength && binary.length - json.buffers[0].byteLength <= 3);
  if (expected?.skinnedMeshes) assert.equal(json.skins?.length ?? 0, expected.skinnedMeshes.length, 'all source skins retained');
  assert.equal(json.animations?.length ?? 0, 0, 'no baked animation clips in the current source');
  for (const view of json.bufferViews) {
    assert.equal(view.buffer, 0);
    assert.ok((view.byteOffset ?? 0) + view.byteLength <= json.buffers[0].byteLength, 'bufferView bounds');
  }
  const accessorReaders = json.accessors.map((a, i) => {
    assert.equal(a.sparse, undefined, 'sparse accessor requires a new verifier');
    const view = json.bufferViews[a.bufferView];
    assert.ok(view, `accessor ${i} bufferView`);
    assert.ok(TYPES[a.componentType] && COMPONENTS[a.type], `accessor ${i} type`);
    const [size, method] = TYPES[a.componentType], components = COMPONENTS[a.type];
    const stride = view.byteStride ?? size * components;
    assert.ok(Number.isInteger(a.count) && a.count > 0, `accessor ${i} count`);
    const offset = a.byteOffset ?? 0;
    assert.ok(offset + (a.count - 1) * stride + size * components <= view.byteLength, `accessor ${i} bounds`);
    const data = new DataView(binary.buffer, binary.byteOffset + (view.byteOffset ?? 0), view.byteLength);
    const get = (index, component = 0) => data[method](offset + index * stride + component * size, true);
    if (a.componentType === 5126) {
      for (let n = 0; n < a.count; n++) for (let c = 0; c < components; c++) assert.ok(Number.isFinite(get(n, c)), `finite accessor ${i}`);
    }
    return { get, count: a.count, components, componentType: a.componentType, normalized: a.normalized ?? false };
  });
  const parents = new Map();
  json.nodes.forEach((node, index) => {
    for (const child of node.children ?? []) {
      assert.ok(json.nodes[child], 'valid child node');
      assert.ok(!parents.has(child), 'one parent per node');
      parents.set(child, index);
    }
    if (node.mesh !== undefined) assert.ok(json.meshes[node.mesh], 'valid node mesh');
  });
  const byId = new Map(json.nodes.map((node, index) => [node.extras?.exportNodeId, { node, index }]));
  if (expected?.nodes) assert.equal(json.nodes.length, expected.nodes.length, 'all source nodes retained');
  for (const source of expected?.nodes ?? []) {
    const found = byId.get(source.id);
    assert.ok(found, `retained ${source.name}`);
    const { node, index } = found;
    assert.equal(node.name, source.name, 'node name retained');
    assert.equal(json.nodes[parents.get(index)]?.extras?.exportNodeId ?? null, source.parentId, `hierarchy ${source.name}`);
    close(node.translation ?? [0, 0, 0], source.translation, `position ${source.name}`);
    close(node.rotation ?? [0, 0, 0, 1], source.rotation, `rotation ${source.name}`);
    close(node.scale ?? [1, 1, 1], source.scale, `scale ${source.name}`);
    if (source.isRig) {
      assert.ok(node.extras.restRotation && node.extras.restPosition, `rest pose ${source.name}`);
    }
  }
  const uniqueJointNodes = new Set();
  for (const [skinIndex, skin] of (json.skins ?? []).entries()) {
    assert.ok(skin.joints.length > 0, `skin ${skinIndex} has joints`);
    assert.equal(new Set(skin.joints).size, skin.joints.length, `skin ${skinIndex} unique joint indices`);
    skin.joints.forEach(index => { assert.ok(json.nodes[index], 'valid skin joint node'); uniqueJointNodes.add(index); });
    if (skin.skeleton !== undefined) assert.ok(json.nodes[skin.skeleton], 'valid skeleton root');
    const ibm = accessorReaders[skin.inverseBindMatrices];
    assert.ok(ibm && ibm.components === 16 && ibm.componentType === 5126, 'inverse bind matrices are float MAT4');
    assert.equal(ibm.count, skin.joints.length, 'one inverse bind matrix per joint');
  }
  let triangles = 0, vertices = 0, meshInstances = 0, skinnedMeshInstances = 0, weightedVertices = 0;
  let minimumWeightSum = Infinity, maximumWeightSum = -Infinity;
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    meshInstances++;
    const skin = node.skin === undefined ? undefined : json.skins?.[node.skin];
    if (node.skin !== undefined) {
      assert.ok(skin, 'valid node skin');
      skinnedMeshInstances++;
      const sourceSkin = expected?.skinnedMeshes?.find(item => item.nodeId === node.extras?.exportNodeId);
      if (expected?.skinnedMeshes) {
        assert.ok(sourceSkin, `retained source skinned mesh ${node.name}`);
        assert.deepEqual(skin.joints.map(index => json.nodes[index].extras?.exportNodeId), sourceSkin.jointIds, 'skin joint order retained');
        const ibm = accessorReaders[skin.inverseBindMatrices];
        sourceSkin.inverseBindMatrices.forEach((matrix, index) => close(Array.from({length:16}, (_, c) => ibm.get(index, c)), matrix, 'inverse bind matrix retained'));
      }
    }
    for (const primitive of json.meshes[node.mesh].primitives) {
      assert.equal(primitive.mode ?? 4, 4, 'triangle primitives');
      const position = accessorReaders[primitive.attributes.POSITION];
      assert.ok(position && position.components === 3, 'position attribute');
      vertices += position.count;
      if (skin) {
        const joints = accessorReaders[primitive.attributes.JOINTS_0];
        const weights = accessorReaders[primitive.attributes.WEIGHTS_0];
        assert.ok(joints && joints.components === 4 && [5121, 5123].includes(joints.componentType) && !joints.normalized, 'joints are unsigned integer VEC4');
        assert.ok(weights && weights.components === 4 && weights.componentType === 5126, 'weights are float VEC4');
        assert.equal(joints.count, position.count, 'joints per vertex');
        assert.equal(weights.count, position.count, 'weights per vertex');
        const sourceSkin = expected?.skinnedMeshes?.find(item => item.nodeId === node.extras?.exportNodeId);
        for (let v = 0; v < position.count; v++) {
          let total = 0;
          for (let c = 0; c < 4; c++) {
            const joint = joints.get(v, c), weight = weights.get(v, c);
            assert.ok(joint >= 0 && joint < skin.joints.length, `all joint indices valid, including zero-weight slots, in ${node.name}`);
            assert.ok(Number.isFinite(weight) && weight >= 0 && weight <= 1, 'skin weights finite and within [0, 1]');
            total += weight;
            if (sourceSkin) {
              assert.equal(joint, sourceSkin.jointIndices[v * 4 + c], 'source joint index retained');
              assert.ok(Math.abs(weight - sourceSkin.jointWeights[v * 4 + c]) < 1e-6, 'source skin weight retained');
            }
          }
          assert.ok(Math.abs(total - 1) < 1e-5, `normalized skin weights in ${node.name}`);
          minimumWeightSum = Math.min(minimumWeightSum, total); maximumWeightSum = Math.max(maximumWeightSum, total);
        }
        weightedVertices += position.count;
      }
      const indices = primitive.indices === undefined ? null : accessorReaders[primitive.indices];
      const count = indices ? indices.count : position.count;
      assert.equal(count % 3, 0, 'whole triangles');
      triangles += count / 3;
      if (indices) for (let i = 0; i < indices.count; i++) assert.ok(indices.get(i) < position.count, 'index within vertex bounds');
      assert.ok(json.materials[primitive.material], 'primitive material');
    }
  }
  if (expected) {
    assert.equal(meshInstances, expected.meshes, 'all source mesh instances retained');
    assert.equal(triangles, expected.triangles, 'all source triangles retained');
    assert.equal(skinnedMeshInstances, expected.skinnedMeshes.length, 'all source skinned mesh instances retained');
  }
  const imageStats = [];
  const exportedTexturePixels = [];
  for (const [index, image] of (json.images ?? []).entries()) {
    assert.equal(image.uri, undefined, 'embedded image');
    assert.equal(image.mimeType, 'image/png');
    const view = json.bufferViews[image.bufferView];
    assert.ok(view, 'image bufferView');
    const data = binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
    const decoded = await canvasAPI.loadImage(data);
    assert.ok(decoded.width > 0 && decoded.height > 0, 'PNG decoded');
    const canvas = canvasAPI.createCanvas(decoded.width, decoded.height), context = canvas.getContext('2d');
    context.drawImage(decoded, 0, 0);
    const pixels = context.getImageData(0, 0, decoded.width, decoded.height).data;
    let visiblePixels = 0, coloredPixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 0) visiblePixels++;
      if (pixels[i] || pixels[i + 1] || pixels[i + 2]) coloredPixels++;
    }
    assert.ok(visiblePixels > 0 && coloredPixels > 0, 'texture pixels are not empty');
    const pixelSHA256 = createHash('sha256').update(pixels).digest('hex');
    exportedTexturePixels.push(`${decoded.width}x${decoded.height}:${pixelSHA256}`);
    imageStats.push({ index, width: decoded.width, height: decoded.height, bytes: view.byteLength, visiblePixels, pixelSHA256 });
  }
  if (expected?.texturePixels) assert.deepEqual([...new Set(exportedTexturePixels)].sort(), [...new Set(expected.texturePixels)].sort(), 'exported pixels match all original textures with glTF Y-flip');
  for (const texture of json.textures ?? []) assert.ok(json.images[texture.source], 'texture image retained');
  const embroidered = json.nodes.filter(n => n.extras?.embroidery);
  const contentIds = expected?.contentIds ?? (await import('../dist/content.js')).IDS;
  assert.deepEqual(embroidered.map(n => n.extras.contentId).sort(), [...contentIds].sort(), 'all nine embroidered entry IDs');
  for (const node of embroidered) {
    const primitive = json.meshes[node.mesh].primitives[0];
    const material = json.materials[primitive.material];
    assert.ok(json.textures[material.pbrMetallicRoughness?.baseColorTexture?.index], `embroidery color texture ${node.name}`);
    assert.equal(material.alphaMode, 'BLEND', `embroidery transparency ${node.name}`);
    assert.ok(material.extras?.threeRenderState?.alphaTest > 0, `original embroidery cutoff recorded ${node.name}`);
    assert.ok(material.extensions?.EXT_materials_bump, `embroidery bump texture ${node.name}`);
  }
  if (expected) assert.equal(expected.compressedTextures, 0);
  return {
    verification: 'PASS: binary structure, accessor bounds/finite values, triangle indices, skin joint bounds/normalized weights/inverse bind matrices, nonempty embedded PNG pixels, nine embroidered entries' + (expected ? ', source hierarchy/transforms/skin attributes, original-to-export PNG pixel hashes' : ''),
    scope: 'Structural/source-parity check; not a Khronos glTF Validator certification or visual approval.',
    bytes: bytes.length, nodes: json.nodes.length, meshes: json.meshes.length, meshInstances,
    triangles, vertices, materials: json.materials.length, textures: json.textures?.length ?? 0,
    images: imageStats, embroideryCount: embroidered.length,
    rigTransformNodes: expected?.rigNodes?.length ?? Object.values(json.nodes.find(n => n.extras?.exportInfo)?.extras.exportInfo.rig ?? {}).flat().length,
    skinnedMeshInstances, uniqueJointNodes: uniqueJointNodes.size, weightedVertices,
    skinWeightSums: weightedVertices ? { min: minimumWeightSum, max: maximumWeightSum } : null,
    skins: json.skins?.length ?? 0, animations: json.animations?.length ?? 0,
    extensionsUsed: json.extensionsUsed ?? [], externalResources: 0
  };
}

// Standalone inspection checks a saved GLB. Export performs the stronger source-parity check.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const path = resolve(project, process.argv[2] ?? 'models/yaohai-coat-study-v3.glb');
  const require = createRequire(import.meta.url);
  let canvasAPI;
  for (const candidate of [process.env.CHARACTER_CANVAS_MODULE, '@napi-rs/canvas', join(dirname(process.execPath), '../node_modules/@napi-rs/canvas')].filter(Boolean)) {
    try { canvasAPI = require(candidate); break; } catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
  }
  assert.ok(canvasAPI, 'Use the bundled Node runtime or set CHARACTER_CANVAS_MODULE to @napi-rs/canvas.');
  const stats = await validateCharacterGLB(await readFile(path), undefined, canvasAPI);
  console.log(`validate: PASS — ${stats.nodes} nodes, ${stats.triangles.toLocaleString('en-US')} triangles, ${stats.images.length} nonempty PNG textures, ${stats.skinnedMeshInstances} skinned mesh instances, ${stats.uniqueJointNodes} unique joints, ${stats.weightedVertices} normalized weighted vertices; standalone structural check, not final art approval`);
}
