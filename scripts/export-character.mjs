#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateCharacterGLB } from './validate-character-glb.mjs';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = join(project, 'dist/character.js');
const outputPath = resolve(project, process.argv[2] ?? 'models/yaohai-coat-study-v3.glb');
assert.equal(outputPath.endsWith('.glb'), true, 'Output must end in .glb');
const distRelative = relative(join(project, 'dist'), outputPath);
assert.ok(distRelative.startsWith('..') || isAbsolute(distRelative), 'Keep the review GLB outside dist to avoid changing the website payload');
const require = createRequire(import.meta.url);
let canvasAPI, canvasVersion;
const moduleCandidates = [process.env.CHARACTER_CANVAS_MODULE, '@napi-rs/canvas', join(dirname(process.execPath), '../node_modules/@napi-rs/canvas')].filter(Boolean);
for (const candidate of moduleCandidates) {
  try { canvasAPI = require(candidate); canvasVersion = require(`${candidate}/package.json`).version; break; }
  catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
}
assert.ok(canvasAPI, 'Install @napi-rs/canvas, use the bundled Node runtime, or set CHARACTER_CANVAS_MODULE to the installed package path.');

// The model only draws to 2D canvases. No DOM, GPU renderer, or browser is needed.
globalThis.HTMLCanvasElement = canvasAPI.Canvas;
globalThis.HTMLImageElement = canvasAPI.Image;
globalThis.ImageData = canvasAPI.ImageData;
const createElement = name => {
  assert.equal(name.toLowerCase(), 'canvas', `Unsupported DOM element ${name}`);
  const canvas = canvasAPI.createCanvas(1, 1);
  // Native Canvas exposes data() while the official exporter interprets any .data
  // value as DataTexture bytes. Hide only this optional method on the DOM shim.
  Object.defineProperty(canvas, 'data', { value: undefined });
  // Wrap exact Buffer bytes; avoids depending on a native wrapper's ArrayBuffer offset.
  canvas.toBlob = (callback, type = 'image/png') => {
    queueMicrotask(() => callback(new Blob([canvas.toBuffer(type)], { type })));
  };
  return canvas;
};
globalThis.document = { createElement, createElementNS: (_namespace, name) => createElement(name) };
globalThis.FileReader = class NodeFileReader {
  result = null;
  error = null;
  readAsArrayBuffer(blob) { this.#read(blob, false); }
  readAsDataURL(blob) { this.#read(blob, true); }
  async #read(blob, dataURL) {
    try {
      const buffer = await blob.arrayBuffer();
      this.result = dataURL ? `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}` : buffer;
      this.onload?.({ target: this });
    } catch (error) { this.error = error; this.onerror?.({ target: this }); }
    this.onloadend?.({ target: this });
  }
};

const sha256 = data => createHash('sha256').update(data).digest('hex');
const source = await readFile(sourcePath);
const sourceHash = sha256(source);
const provenance = JSON.parse(await readFile(join(project, 'scripts/vendor/provenance.json'), 'utf8'));
assert.equal(sha256(await readFile(join(project, 'scripts/vendor/GLTFExporter.js'))), provenance.localExporterSHA256, 'Exporter matches documented r180 source adaptation');
const THREE = await import('../dist/vendor/three.module.js');
assert.equal(THREE.REVISION, '180', 'Three runtime and exporter must both be r180');
const { GLTFExporter } = await import('./vendor/GLTFExporter.js');
const { createCharacter } = await import(pathToFileURL(sourcePath).href);
const { IDS } = await import('../dist/content.js');
const character = createCharacter();
try {
  const rigNodes = Object.values(character.rig).flat();
  const materials = new Set(), textures = new Set(), objects = [];
  character.group.traverse(node => objects.push(node));
  objects.forEach((node, i) => { node.userData.exportNodeId = `n${String(i).padStart(4, '0')}`; });
  let meshes = 0, triangles = 0, compressedTextures = 0;
  const nodes = objects.map(node => {
    if (node.isMesh) {
      meshes++;
      triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
    }
    return {
      id: node.userData.exportNodeId, name: node.name || undefined,
      parentId: node === character.group ? null : node.parent.userData.exportNodeId,
      translation: node.position.toArray(), rotation: node.quaternion.toArray(), scale: node.scale.toArray(),
      isRig: rigNodes.includes(node)
    };
  });
  for (const [i, material] of [...materials].entries()) {
    material.name ||= `CharacterMaterial_${String(i + 1).padStart(2, '0')}`;
    material.userData.threeRenderState = {
      depthWrite: material.depthWrite, depthTest: material.depthTest,
      alphaTest: material.alphaTest, transparent: material.transparent,
      polygonOffset: material.polygonOffset, polygonOffsetFactor: material.polygonOffsetFactor,
      polygonOffsetUnits: material.polygonOffsetUnits
    };
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  }
  for (const texture of textures) if (texture.isCompressedTexture) compressedTextures++;
  assert.equal(compressedTextures, 0, 'Compressed textures require separate official r180 TextureUtils and a renderer; this script intentionally does not approximate them.');
  character.group.userData.exportInfo = {
    label: 'Yaohai coat study v3 — current procedural iteration',
    status: 'Procedural iteration with partial skeletal skinning; not a final high-detail sculpt, likeness approval, or baked cinematic animation.',
    source: 'dist/character.js', sourceSHA256: sourceHash,
    coordinates: { up: '+Y', front: '+Z', anatomicalLeft: '+X', feetAt: 0 },
    rig: Object.fromEntries(Object.entries(character.rig).map(([key, value]) => [key, Array.isArray(value) ? value.map(v => v.userData.exportNodeId) : value.userData.exportNodeId])),
    focusTargets: Object.fromEntries(Object.entries(character.focusPoints).map(([id, item]) => [id, {
      node: item.node.userData.exportNodeId, position: item.position.toArray(), normal: item.normal.toArray()
    }])),
    notes: ['Arms and legs use skeletal skinning; head, hands, shoes and coat panels retain their parent transform hierarchy. No baked animation clips.', 'PBR textures embedded. EXT_materials_bump requires viewer support.', 'Three-specific depthWrite, polygonOffset, and simultaneous alphaTest + transparency are recorded as material extras, not portable glTF rendering features.']
  };
  character.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(character.group);
  const texturePixels = [];
  for (const texture of textures) {
    const sourceImage = texture.image, canvas = createElement('canvas');
    canvas.width = sourceImage.width; canvas.height = sourceImage.height;
    const context = canvas.getContext('2d');
    if (texture.flipY) { context.translate(0, canvas.height); context.scale(1, -1); }
    context.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);
    // Compare decoded PNG pixels, including native alpha premultiplication rounding.
    const decoded = await canvasAPI.loadImage(canvas.toBuffer('image/png'));
    const roundtrip = canvasAPI.createCanvas(canvas.width, canvas.height);
    const roundtripContext = roundtrip.getContext('2d');
    roundtripContext.drawImage(decoded, 0, 0);
    texturePixels.push(`${canvas.width}x${canvas.height}:${sha256(roundtripContext.getImageData(0, 0, canvas.width, canvas.height).data)}`);
  }
  const skinnedMeshes = objects.filter(node => node.isSkinnedMesh).map(node => ({
    nodeId: node.userData.exportNodeId,
    jointIds: node.skeleton.bones.map(bone => bone.userData.exportNodeId),
    inverseBindMatrices: node.skeleton.boneInverses.map(matrix => new THREE.Matrix4().copy(matrix).multiply(node.bindMatrix).toArray()),
    jointIndices: Array.from(node.geometry.attributes.skinIndex.array),
    jointWeights: Array.from(node.geometry.attributes.skinWeight.array)
  }));
  const expected = { nodes, meshes, triangles, compressedTextures, contentIds: IDS, rigNodes, texturePixels, skinnedMeshes };
  const warnings = [];
  const originalWarn = console.warn;
  let result;
  try {
    console.warn = (...args) => { warnings.push(args.map(String).join(' ')); originalWarn(...args); };
    result = await new GLTFExporter().parseAsync(character.group, { binary: true, trs: true, onlyVisible: false, maxTextureSize: Infinity });
  } finally { console.warn = originalWarn; }
  assert.equal(sha256(await readFile(sourcePath)), sourceHash, 'Character source changed during export; run again after model updates finish.');
  const bytes = Buffer.from(result);
  const stats = await validateCharacterGLB(bytes, expected, canvasAPI);
  const report = {
    label: 'Current procedural character iteration with partial skeletal skinning; not final high-detail',
    createdAt: new Date().toISOString(), source: 'dist/character.js', sourceSHA256: sourceHash,
    glbSHA256: sha256(bytes), output: relative(project, outputPath), threeRevision: THREE.REVISION,
    exporterUpstream: provenance.sources['GLTFExporter.js'], canvasPackageVersion: canvasVersion,
    bounds: { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new THREE.Vector3()).toArray() },
    ...stats, warnings
  };
  await mkdir(dirname(outputPath), { recursive: true });
  const temporary = `${outputPath}.${process.pid}.tmp`;
  await writeFile(temporary, bytes);
  await rename(temporary, outputPath);
  await writeFile(outputPath.replace(/\.glb$/, '.validation.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`export: PASS — ${relative(project, outputPath)} (${(bytes.length / 1024 / 1024).toFixed(2)} MiB), ${stats.nodes} nodes, ${stats.triangles.toLocaleString('en-US')} triangles, ${stats.images.length} embedded textures, ${stats.embroideryCount} embroidered entries, ${stats.skinnedMeshInstances} skinned mesh instances / ${stats.uniqueJointNodes} unique joints / ${stats.animations} animation clips`);
} finally { character.dispose(); }
