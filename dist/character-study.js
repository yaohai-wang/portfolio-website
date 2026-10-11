import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const MODEL_URL = new URL('./assets/character/head-study.glb', import.meta.url);
const MODEL_DIRECTORY = new URL('.', MODEL_URL);
const VIEW_NAMES = { front: '正面', quarter: '斜侧', side: '侧面', free: '自由视角' };
const MORPH_NAMES = new Set(['Blink_L', 'Blink_R', 'Smile_L', 'Smile_R', 'Look_Left', 'Look_Right']);

// Fit every box corner in camera space; a sphere wastes space around a portrait.
export function cameraFit(box, aspect, verticalFov = 35, direction = new THREE.Vector3(0, 0, 1)) {
  if (box.isEmpty() || !Number.isFinite(aspect) || aspect <= 0 || !Number.isFinite(verticalFov) || verticalFov <= 0 || verticalFov >= 180) throw new Error('模型范围无效。');
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  if (![sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius].every(Number.isFinite) || sphere.radius <= 0) {
    throw new Error('模型缺少可显示的几何。');
  }
  const vertical = THREE.MathUtils.degToRad(verticalFov) / 2;
  const horizontal = Math.atan(Math.tan(vertical) * aspect);
  if (![direction.x, direction.y, direction.z].every(Number.isFinite) || direction.lengthSq() < 1e-12) throw new Error('相机方向无效。');
  const forward = direction.clone().normalize();
  const worldUp = Math.abs(forward.y) > 0.999999 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();
  let distance = 0;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    const corner = new THREE.Vector3(x, y, z).sub(sphere.center);
    const depth = corner.dot(forward);
    distance = Math.max(distance, depth + Math.abs(corner.dot(right)) / (Math.tan(horizontal) * 0.9), depth + Math.abs(corner.dot(up)) / (Math.tan(vertical) * 0.9));
  }
  return { center: sphere.center, radius: sphere.radius, distance };
}

export function viewDirection(view) {
  const yaw = { front: 0, quarter: Math.PI / 4, side: Math.PI / 2 }[view];
  if (yaw === undefined) throw new Error('未知视角。');
  return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
}

// Blender can export one synchronized timeline as separate clips per object.
// Merge disjoint bindings, while preferring an explicitly authored whole-face clip.
export function expressionClip(clips) {
  const valid = clips.filter(clip => clip.tracks.length && clip.duration > 0);
  const authored = valid.find(clip => clip.name === 'Head_LookAlive');
  if (authored) return authored;
  if (!valid.length) return null;
  const tracks = new Map();
  let duration = 0;
  for (const clip of valid) {
    duration = Math.max(duration, clip.duration);
    for (const track of clip.tracks) {
      if (tracks.has(track.name)) {
        // Alternate takes cannot be combined on the same property.
        console.warn(`Character study: duplicate animation binding ${track.name}; keeping the first take.`);
        continue;
      }
      tracks.set(track.name, track.clone());
    }
  }
  return new THREE.AnimationClip('Head_LookAlive_Combined', duration, [...tracks.values()]);
}

function disposeModel(root) {
  if (!root) return;
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [].concat(object.material || [])) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
    if (object.skeleton?.boneTexture) textures.add(object.skeleton.boneTexture);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) {
    texture.dispose();
    if (typeof texture.source?.data?.close === 'function') texture.source.data.close();
  }
  for (const material of materials) material.dispose();
}

export class CharacterStudy {
  constructor(elements) {
    this.ui = elements;
    this.disposed = false;
    this.ready = false;
    this.contextLost = false;
    this.playing = false;
    this.glassesVisible = true;
    this.view = 'front';
    this.light = 'neutral';
    this.frame = 0;
    this.lastTime = null;
    this.expressionTime = 0;
    this.glasses = [];
    this.morphs = [];
    this.clip = null;
    this.listeners = [];
    this.abort = new AbortController();
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (THREE.REVISION !== '180') throw new Error('三维库版本不一致。');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('aria-label', '可旋转三维头像。方向键旋转，Home 复位，空格播放或暂停表情。');
    this.ui.mount.replaceChildren(this.canvas);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = false;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.7;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI - 0.08;
    this.controls.enabled = false;
    this.controls.addEventListener('change', this.onControlsChange = () => this.requestFrame());
    this.controls.addEventListener('start', this.onControlsStart = () => this.setViewLabel('free'));
    this.addListener(this.canvas, 'keydown', event => this.onKey(event));
    this.addListener(this.canvas, 'webglcontextlost', event => {
      event.preventDefault();
      this.contextLost = true;
      this.pauseFrame();
      this.showError('三维显示暂时中断', '浏览器释放了图形资源。点击重新加载恢复头像。');
    });
    this.addListener(document, 'visibilitychange', () => {
      if (document.hidden) this.pauseFrame();
      else this.requestFrame();
    });
    this.addListener(this.motionQuery, 'change', event => {
      if (event.matches && this.playing) this.toggleExpression();
    });
    this.createLighting();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.ui.mount);
    this.resize();
    this.setLighting('neutral');
    this.load();
  }

  addListener(target, name, handler) {
    target.addEventListener(name, handler);
    this.listeners.push(() => target.removeEventListener(name, handler));
  }

  createLighting() {
    this.hemisphere = new THREE.HemisphereLight(0xf4f5ff, 0x807368, 1.5);
    this.key = new THREE.DirectionalLight(0xffffff, 2.7);
    this.fill = new THREE.DirectionalLight(0xffffff, 0.9);
    this.rim = new THREE.DirectionalLight(0xffffff, 1.5);
    this.scene.add(this.hemisphere, this.key, this.fill, this.rim);
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(room, 0.035);
    this.scene.environment = this.environment.texture;
    room.dispose();
    pmrem.dispose();
  }

  setLighting(mode) {
    if (!['neutral', 'soft'].includes(mode) || this.contextLost) return;
    this.light = mode;
    const soft = mode === 'soft';
    this.hemisphere.intensity = soft ? 1.7 : 1.3;
    this.key.color.set(soft ? 0xffebdb : 0xffffff);
    this.key.intensity = soft ? 2.2 : 2.6;
    this.fill.color.set(soft ? 0xe0eaff : 0xffffff);
    this.fill.intensity = soft ? 1.25 : 0.9;
    this.rim.color.set(soft ? 0xffeee0 : 0xffffff);
    this.rim.intensity = soft ? 1.4 : 1;
    this.scene.environmentIntensity = soft ? 0.48 : 0.4;
    this.renderer.toneMappingExposure = soft ? 0.95 : 0.9;
    this.key.position.set(-3, 4, 5);
    this.fill.position.set(4, 1.5, 3);
    this.rim.position.set(1, 3, -4);
    for (const button of this.ui.lightButtons) button.setAttribute('aria-pressed', String(button.dataset.light === mode));
    this.ui.mount.dataset.light = mode;
    this.requestFrame();
  }

  async load() {
    this.ui.status.hidden = false;
    this.ui.status.classList.remove('is-error');
    this.ui.statusTitle.textContent = '正在载入头像';
    this.ui.statusDetail.textContent = '准备三维模型与材质。';
    this.ui.retry.hidden = true;
    this.ui.mount.dataset.state = 'loading';
    this.disableControls();
    try {
      const response = await fetch(MODEL_URL, { signal: this.abort.signal, cache: 'no-store' });
      if (!response.ok) {
        if (response.status === 404) throw new Error('头像文件尚未就绪。模型导出后，点击重新加载；原主页仍可正常使用。');
        throw new Error(`无法读取头像文件（${response.status}）。请稍后重试。`);
      }
      const buffer = await response.arrayBuffer();
      if (this.disposed) return;
      const gltf = await new GLTFLoader().parseAsync(buffer, MODEL_DIRECTORY.href);
      if (this.disposed || this.contextLost) { disposeModel(gltf.scene); return; }
      this.model = gltf.scene;
      this.model.updateMatrixWorld(true);
      this.box = new THREE.Box3().setFromObject(this.model, true);
      this.fit = cameraFit(this.box, this.camera.aspect, this.camera.fov);
      this.scene.add(this.model);
      this.model.traverse(object => {
        if (object.name.startsWith('Glasses_')) this.glasses.push({ object, visible: object.visible });
        if (object.morphTargetDictionary && object.morphTargetInfluences) {
          for (const [name, index] of Object.entries(object.morphTargetDictionary)) {
            if (MORPH_NAMES.has(name)) this.morphs.push({ object, name, index, baseline: object.morphTargetInfluences[index] || 0 });
          }
        }
      });
      this.clip = expressionClip(gltf.animations);
      if (this.clip) {
        this.mixer = new THREE.AnimationMixer(this.model);
        this.action = this.mixer.clipAction(this.clip);
        this.action.play();
      }
      this.ready = true;
      this.controls.enabled = true;
      this.ui.status.hidden = true;
      this.ui.mount.dataset.state = 'ready';
      this.ui.mount.dataset.expression = this.clip ? 'animation' : this.morphs.length ? 'morph' : 'unavailable';
      this.ui.mount.dataset.glassesCount = String(this.glasses.length);
      for (const button of [...this.ui.viewButtons, ...this.ui.lightButtons, this.ui.fit]) button.disabled = false;
      this.ui.glasses.disabled = !this.glasses.length;
      this.ui.expression.disabled = !this.hasExpression();
      this.ui.neutral.disabled = !this.hasExpression();
      this.ui.glasses.textContent = this.glasses.length ? '摘下眼镜' : '未提供独立眼镜';
      this.ui.glasses.setAttribute('aria-pressed', 'true');
      this.ui.mount.dataset.glasses = 'true';
      this.setView('front');
      this.playing = false;
      this.updateExpressionButton();
      const expressionNote = this.clip ? '已载入眨眼、注视与微笑动画，可播放检查。' : this.morphs.length ? '已载入眼睑与微笑形变，可播放检查。' : '此小样未提供可播放的表情动画或指定形变。';
      this.ui.assetNote.textContent = `三维头像已载入。${expressionNote}${this.glasses.length ? '可摘镜核对眼鼻唇。' : '此文件未提供可单独摘下的眼镜。'}`;
      this.requestFrame();
    } catch (error) {
      if (this.disposed || error.name === 'AbortError') return;
      console.error('Character study:', error);
      this.showError('头像暂时无法显示', error.message || '模型解析失败。请重新加载。');
    }
  }

  hasExpression() { return Boolean(this.clip || this.morphs.length); }

  disableControls() {
    for (const button of [...this.ui.viewButtons, ...this.ui.lightButtons, this.ui.fit, this.ui.glasses, this.ui.expression, this.ui.neutral]) button.disabled = true;
  }

  showError(title, detail) {
    this.disableControls();
    if (this.controls) this.controls.enabled = false;
    this.ui.mount.dataset.state = 'error';
    this.ui.status.hidden = false;
    this.ui.status.classList.add('is-error');
    this.ui.statusTitle.textContent = title;
    this.ui.statusDetail.textContent = detail;
    this.ui.retry.hidden = false;
    this.ui.assetNote.textContent = '当前未显示可验收的三维头像。可重新加载，或返回主页。';
  }

  setViewLabel(view) {
    this.view = view;
    this.ui.viewLabel.textContent = VIEW_NAMES[view];
    for (const button of this.ui.viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    this.ui.mount.dataset.view = view;
  }

  updateCameraLimits() {
    this.camera.near = Math.max(0.001, this.fit.radius * 0.005);
    this.camera.far = Math.max(10, this.fit.distance * 30);
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = this.fit.radius * 1.05;
    this.controls.maxDistance = this.fit.distance * 4;
  }

  setView(view) {
    if (!this.ready || this.contextLost) return;
    const direction = viewDirection(view);
    this.fit = cameraFit(this.box, this.camera.aspect, this.camera.fov, direction);
    this.updateCameraLimits();
    this.controls.target.copy(this.fit.center);
    this.camera.position.copy(this.fit.center).addScaledVector(direction, this.fit.distance);
    this.controls.update();
    this.setViewLabel(view);
    this.requestFrame();
  }

  fitView() {
    if (!this.ready || this.contextLost) return;
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    this.fit = cameraFit(this.box, this.camera.aspect, this.camera.fov, direction);
    this.updateCameraLimits();
    this.controls.target.copy(this.fit.center);
    this.camera.position.copy(this.fit.center).addScaledVector(direction, this.fit.distance);
    this.controls.update();
    this.requestFrame();
  }

  resize() {
    if (this.disposed || this.contextLost) return;
    const { width, height } = this.ui.mount.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const previousFit = this.ready ? cameraFit(this.box, this.camera.aspect, this.camera.fov, offset).distance : null;
    this.camera.aspect = width / height;
    this.renderer.setSize(width, height);
    this.camera.updateProjectionMatrix();
    if (this.ready) {
      this.fit = cameraFit(this.box, this.camera.aspect, this.camera.fov, offset);
      const relativeZoom = previousFit ? offset.length() / previousFit : 1;
      this.updateCameraLimits();
      this.controls.target.copy(this.fit.center);
      this.camera.position.copy(this.fit.center).addScaledVector(offset.normalize(), Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, this.fit.distance * relativeZoom)));
      this.controls.update();
    }
    this.requestFrame();
  }

  toggleGlasses() {
    if (!this.ready || !this.glasses.length || this.contextLost) return;
    this.glassesVisible = !this.glassesVisible;
    for (const { object, visible } of this.glasses) object.visible = this.glassesVisible && visible;
    this.ui.glasses.textContent = this.glassesVisible ? '摘下眼镜' : '戴上眼镜';
    this.ui.glasses.setAttribute('aria-pressed', String(this.glassesVisible));
    this.ui.mount.dataset.glasses = String(this.glassesVisible);
    this.requestFrame();
  }

  updateExpressionButton() {
    this.ui.expression.textContent = this.hasExpression() ? (this.playing ? '暂停表情' : '播放表情') : '未提供表情';
    this.ui.expression.setAttribute('aria-pressed', String(this.playing));
    this.ui.mount.dataset.playing = String(this.playing);
  }

  toggleExpression() {
    if (!this.ready || !this.hasExpression() || this.contextLost) return;
    this.playing = !this.playing;
    if (this.playing && this.action && !this.action.isRunning()) this.action.reset().play();
    this.lastTime = null;
    this.updateExpressionButton();
    this.requestFrame();
  }

  neutralExpression() {
    if (!this.ready || this.contextLost) return;
    this.playing = false;
    this.expressionTime = 0;
    this.mixer?.stopAllAction();
    for (const morph of this.morphs) morph.object.morphTargetInfluences[morph.index] = 0;
    this.updateExpressionButton();
    this.requestFrame();
  }

  updateMorphs(delta) {
    this.expressionTime += delta;
    for (const morph of this.morphs) {
      let value;
      if (morph.name.startsWith('Blink')) {
        const phase = (this.expressionTime + (morph.name.endsWith('_R') ? 0.012 : 0)) % 3.7;
        value = phase > 3.36 && phase < 3.61 ? Math.sin((phase - 3.36) / 0.25 * Math.PI) : 0;
      } else if (morph.name === 'Look_Left' || morph.name === 'Look_Right') {
        const gaze = Math.sin(this.expressionTime * 0.72) * 0.35;
        value = morph.name === 'Look_Left' ? Math.max(0, gaze) : Math.max(0, -gaze);
      } else {
        const side = morph.name.endsWith('_L') ? 1 : 0.68;
        value = Math.pow((Math.sin(this.expressionTime * 0.55 - Math.PI / 2) + 1) / 2, 2) * 0.22 * side;
      }
      morph.object.morphTargetInfluences[morph.index] = THREE.MathUtils.clamp(morph.baseline + value, 0, 1);
    }
  }

  onKey(event) {
    if (!this.ready || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Space') { event.preventDefault(); this.toggleExpression(); return; }
    if (event.key === 'Home') { event.preventDefault(); this.setView('front'); return; }
    const directions = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.075], ArrowDown: [0, 0.075] };
    if (!directions[event.key]) return;
    event.preventDefault();
    const spherical = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    spherical.theta += directions[event.key][0];
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + directions[event.key][1], this.controls.minPolarAngle, this.controls.maxPolarAngle);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
    this.controls.update();
    this.setViewLabel('free');
    this.requestFrame();
  }

  requestFrame() {
    if (this.disposed || this.contextLost || document.hidden || this.frame) return;
    this.frame = requestAnimationFrame(time => this.render(time));
  }

  render(time) {
    this.frame = 0;
    if (this.disposed || this.contextLost || document.hidden) return;
    const delta = this.lastTime === null ? 0 : Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;
    if (this.playing && this.ready) {
      if (this.mixer) this.mixer.update(delta);
      else this.updateMorphs(delta);
    }
    this.renderer.render(this.scene, this.camera);
    if (this.playing && this.ready) this.requestFrame();
    else this.lastTime = null;
  }

  pauseFrame() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastTime = null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    this.pauseFrame();
    this.resizeObserver?.disconnect();
    for (const remove of this.listeners) remove();
    this.controls?.removeEventListener('change', this.onControlsChange);
    this.controls?.removeEventListener('start', this.onControlsStart);
    this.controls?.dispose();
    this.mixer?.stopAllAction();
    if (this.model) this.mixer?.uncacheRoot(this.model);
    disposeModel(this.model);
    this.environment?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.canvas?.remove();
  }
}

function boot() {
  const byId = id => document.getElementById(id);
  const ui = {
    mount: byId('study-canvas'), status: byId('study-status'), statusTitle: byId('status-title'), statusDetail: byId('status-detail'),
    retry: byId('retry'), viewLabel: byId('view-label'), fit: byId('fit-view'), glasses: byId('glasses-toggle'), expression: byId('expression-toggle'),
    neutral: byId('expression-neutral'), assetNote: byId('asset-note'), viewButtons: [...document.querySelectorAll('[data-view]')], lightButtons: [...document.querySelectorAll('[data-light]')],
  };
  let study;
  const start = () => {
    study?.dispose();
    study = null;
    for (const button of [...ui.viewButtons, ...ui.lightButtons, ui.fit, ui.glasses, ui.expression, ui.neutral]) button.disabled = true;
    try { study = new CharacterStudy(ui); }
    catch (error) {
      console.error('Character study renderer:', error);
      ui.status.hidden = false;
      ui.status.classList.add('is-error');
      ui.statusTitle.textContent = '无法启动三维显示';
      ui.statusDetail.textContent = '请使用支持 WebGL 的浏览器，或重新加载。原主页仍可正常使用。';
      ui.retry.hidden = false;
      ui.mount.dataset.state = 'error';
    }
  };
  ui.retry.addEventListener('click', start);
  ui.fit.addEventListener('click', () => study?.fitView());
  ui.glasses.addEventListener('click', () => study?.toggleGlasses());
  ui.expression.addEventListener('click', () => study?.toggleExpression());
  ui.neutral.addEventListener('click', () => study?.neutralExpression());
  for (const button of ui.viewButtons) button.addEventListener('click', () => study?.setView(button.dataset.view));
  for (const button of ui.lightButtons) button.addEventListener('click', () => study?.setLighting(button.dataset.light));
  window.addEventListener('pagehide', event => event.persisted ? study?.pauseFrame() : study?.dispose());
  window.addEventListener('pageshow', event => { if (event.persisted) study?.requestFrame(); });
  start();
}

if (typeof document !== 'undefined') boot();
