import { EMBROIDERY_ANCHORS, clamp, easeInOut, easeOut, fitIllustration, embroideryCamera, embroideryHitTargets, createMotionController } from './illustrated-layout.js';
import { createBlinkController } from './illustrated-blink.js';
import { createIllustrationRig } from './illustrated-rig.js';
import { ENTRANCE_DURATION, GREETING_DURATION, sampleEntrance, sampleGreeting } from './illustrated-physics.js';

const HOME = { x: 0, y: 0, scale: 1 };
const lerp = (a, b, p) => a + (b - a) * p;

export function createScene(container, options = {}) {
  const doc = container.ownerDocument;
  const view = doc.defaultView;
  const motionEnvironment = {
    now: () => view.performance.now(),
    requestFrame: callback => view.requestAnimationFrame(callback),
    cancelFrame: frame => view.cancelAnimationFrame(frame),
  };
  const cameraMotion = createMotionController(motionEnvironment);
  const introMotion = createMotionController(motionEnvironment);
  const actionMotion = createMotionController(motionEnvironment);
  let disposed = false, ready = false, interactive = true, reduced = !!options.reducedMotion;
  let introPlaying = false, focused = false, restoring = false, selected = null, hover = null;
  let labels = { ...options.labels }, cameraPose = { ...HOME }, artSize = { width: 1, height: 1 };
  let focusEpoch = 0, introEpoch = 0, aspect = 2 / 3;
  let actionEpoch = 0, actionPlaying = false, rig = null;
  const anchors = options.anchors || EMBROIDERY_ANCHORS;
  const anchorById = new Map(anchors.map(anchor => [anchor.id, anchor]));
  const listeners = [];
  const on = (element, type, listener, settings) => {
    element.addEventListener(type, listener, settings);
    listeners.push(() => element.removeEventListener(type, listener, settings));
  };
  const element = (tag, className, parent) => {
    const node = doc.createElement(tag);
    node.className = className;
    parent?.append(node);
    return node;
  };
  const stage = element('div', 'illustrated-stage', container);
  stage.tabIndex = 0;
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', container.getAttribute('aria-label') || 'Character');
  stage.dataset.renderer = 'illustration';
  stage.dataset.state = 'loading';
  stage.classList.toggle('is-reduced', reduced);
  const portal = element('div', 'illustrated-portal', stage);
  portal.setAttribute('aria-hidden', 'true');
  element('div', 'illustrated-portal-core', portal);
  element('div', 'illustrated-portal-rim', portal);
  element('div', 'illustrated-portal-aura', portal);
  const shadow = element('div', 'illustrated-ground-shadow', stage);
  shadow.setAttribute('aria-hidden', 'true');
  const camera = element('div', 'illustrated-camera', stage);
  const frame = element('div', 'illustrated-frame', camera);
  const sway = element('div', 'illustrated-sway', frame);
  const breath = element('div', 'illustrated-breath', sway);
  const image = element('img', 'illustrated-character', breath);
  image.alt = '';
  image.draggable = false;
  image.decoding = 'async';
  image.fetchPriority = 'high';
  const rigCanvas = element('canvas', 'illustrated-rig', breath);
  rigCanvas.setAttribute('aria-hidden', 'true');
  const cleanImage = new view.Image();
  cleanImage.decoding = 'async';
  cleanImage.src = './assets/character-motion-clean-v1.png';
  const cleanReady = cleanImage.decode().then(() => true, () => false);
  const eyelids = element('div', 'illustrated-eyelids', breath);
  eyelids.setAttribute('aria-hidden', 'true');
  const eyeImages = ['left', 'right'].map(side => {
    const eye = element('img', `illustrated-eyelid illustrated-eyelid-${side}`, eyelids);
    eye.alt = '';
    eye.draggable = false;
    eye.decoding = 'async';
    eye.fetchPriority = 'low';
    return eye;
  });
  let blinkReady = false;
  const blinkMotion = createBlinkController({
    setTimer: (callback, delay) => view.setTimeout(callback, delay),
    clearTimer: timer => view.clearTimeout(timer),
    onChange: (closed, duration) => {
      eyelids.style.transitionDuration = `${duration}ms`;
      eyelids.style.opacity = closed ? '1' : '0';
    },
  });
  const hitLayer = element('div', 'illustrated-embroidery', breath);
  const buttons = new Map();

  function showHover(id, button) {
    if (disposed || !canInteract()) return;
    hover = id;
    stage.classList.toggle('is-inspecting', !!id);
    syncIdleMotion();
    if (!id) { options.onHover?.(null); return; }
    const rectangle = button.getBoundingClientRect();
    const bounds = container.getBoundingClientRect();
    options.onHover?.(id, rectangle.left + rectangle.width / 2 - bounds.left, rectangle.top - bounds.top);
  }
  for (const anchor of anchors) {
    const button = element('button', 'embroidery-hit', hitLayer);
    button.type = 'button';
    button.dataset.embroidery = anchor.id;
    button.setAttribute('aria-label', labels[anchor.id] || anchor.id);
    button.setAttribute('aria-haspopup', 'dialog');
    button.style.left = `${anchor.x * 100}%`;
    button.style.top = `${anchor.y * 100}%`;
    const ring = element('span', 'embroidery-focus-ring', button);
    ring.setAttribute('aria-hidden', 'true');
    buttons.set(anchor.id, button);
    on(button, 'pointerenter', () => showHover(anchor.id, button));
    on(button, 'pointerleave', () => { if (doc.activeElement !== button) showHover(null); });
    on(button, 'focus', () => showHover(anchor.id, button));
    on(button, 'blur', () => showHover(null));
    on(button, 'click', event => {
      // The buttons have no data-open attribute: the app receives exactly one pick.
      if (!canInteract()) { event.preventDefault(); return; }
      options.onSelect?.(anchor.id, button);
    });
  }

  function canInteract() { return ready && interactive && !introPlaying && !actionPlaying && !focused && !restoring && !disposed; }
  function syncIdleMotion() {
    const idle = canInteract() && !reduced && !doc.hidden;
    // Stabilize the cloth while an embroidery target is focused, but allow
    // eye-only blinks after returning from a story with keyboard focus intact.
    stage.classList.toggle('is-idle-animated', idle && !hover);
    blinkMotion.setActive(idle && blinkReady);
  }
  function updateInteractive() {
    const enabled = canInteract();
    for (const button of buttons.values()) button.disabled = !enabled;
    stage.classList.toggle('is-interactive', enabled);
    stage.tabIndex = interactive && !disposed ? 0 : -1;
    if (!enabled) {
      hover = null;
      stage.classList.remove('is-inspecting');
      options.onHover?.(null);
      stage.style.setProperty('--pointer-x', '0px');
      stage.style.setProperty('--pointer-y', '0px');
      stage.style.setProperty('--pointer-lean', '0deg');
    }
    syncIdleMotion();
  }
  function setCamera(pose) {
    cameraPose = pose;
    camera.style.transform = `translate3d(${pose.x}px,${pose.y}px,0) scale(${pose.scale})`;
  }
  function resize() {
    if (disposed) return;
    // This artwork has generous transparent side margins (opaque x=217..837 / 1024).
    // Let those margins extend beyond a phone screen so the face stays readable;
    // the full visible silhouette and all embroidery still fit inside the stage.
    const fittingWidth = container.clientWidth < 600 ? container.clientWidth * 1.24 : container.clientWidth;
    artSize = fitIllustration(fittingWidth, container.clientHeight, aspect);
    stage.style.setProperty('--art-width', `${artSize.width}px`);
    stage.style.setProperty('--art-height', `${artSize.height}px`);
    for (const target of embroideryHitTargets(anchors, artSize)) {
      const button = buttons.get(target.id);
      button.style.left = `${target.x}px`;
      button.style.top = `${target.y}px`;
      button.style.setProperty('--hit-shift-x', `${target.shiftX}px`);
      button.style.setProperty('--hit-shift-y', `${target.shiftY}px`);
    }
    const anchor = anchorById.get(selected);
    if (focused && anchor && !cameraMotion.running) setCamera(embroideryCamera(anchor, artSize));
    if (hover) showHover(hover, buttons.get(hover));
  }
  const observer = new view.ResizeObserver(resize);
  observer.observe(container);
  on(stage, 'pointermove', event => {
    if (!canInteract() || reduced || event.pointerType === 'touch') return;
    const bounds = stage.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / Math.max(1, bounds.width) - .5, -.5, .5);
    const y = clamp((event.clientY - bounds.top) / Math.max(1, bounds.height) - .5, -.5, .5);
    stage.style.setProperty('--pointer-x', `${x * 9}px`);
    stage.style.setProperty('--pointer-y', `${y * 5}px`);
    stage.style.setProperty('--pointer-lean', `${x * .24}deg`);
  });
  on(stage, 'pointerleave', () => {
    stage.style.setProperty('--pointer-x', '0px');
    stage.style.setProperty('--pointer-y', '0px');
    stage.style.setProperty('--pointer-lean', '0deg');
  });
  on(doc, 'visibilitychange', () => {
    if (doc.hidden) { if (introPlaying) skipIntro(); if (actionPlaying) stopAction(); }
    syncIdleMotion();
  });
  on(stage, 'keydown', event => {
    if (!canInteract() || event.target !== stage || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    buttons.values().next().value?.focus();
  });

  function endIntro() {
    const wasPlaying = introPlaying;
    introPlaying = false;
    stage.classList.remove('is-intro');
    if (!actionPlaying) stage.classList.remove('is-performing');
    stage.dataset.state = ready ? 'idle' : 'loading';
    portal.removeAttribute('style');
    frame.style.opacity = '';
    frame.style.translate = '';
    frame.style.scale = '';
    shadow.removeAttribute('style');
    rig?.clear();
    updateInteractive();
    if (wasPlaying) {
      options.onIntroPhase?.('complete');
      options.onIntroEnd?.();
    }
  }
  function skipIntro() {
    ++introEpoch;
    introMotion.cancel();
    endIntro();
  }
  async function replayIntro() {
    if (disposed || !ready) return;
    stopAction();
    skipIntro();
    ++focusEpoch;
    cameraMotion.cancel();
    focused = false;
    restoring = false;
    stage.classList.remove('is-focused');
    setSelected(null);
    setCamera({ ...HOME });
    options.onTransitionProgress?.(0);
    updateInteractive();
    if (reduced || !rig) { options.onIntroEnd?.(); return; }
    const epoch = ++introEpoch;
    introPlaying = true;
    stage.classList.add('is-intro', 'is-performing');
    stage.dataset.state = 'intro';
    updateInteractive();
    options.onIntroStart?.();
    let previousPhase;
    await introMotion.run(ENTRANCE_DURATION * 1000, p => {
      const pose = sampleEntrance(p * ENTRANCE_DURATION);
      rig.render(pose, { entrance: true, depth: pose.depthScale });
      shadow.style.opacity = String(pose.shadowOpacity * 1.75);
      shadow.style.scale = String(pose.shadowScale * pose.depthScale);
      const phase = pose.phase;
      if (phase !== previousPhase) { previousPhase = phase; options.onIntroPhase?.(phase); }
    });
    if (disposed || epoch !== introEpoch) return;
    endIntro();
  }
  function stopAction() {
    ++actionEpoch;
    actionMotion.cancel();
    if (!actionPlaying) return;
    actionPlaying = false;
    stage.classList.remove('is-performing', 'is-action');
    stage.dataset.state = ready ? 'idle' : 'loading';
    rig?.clear();
    updateInteractive();
  }
  async function playAction(name = 'wave') {
    if (disposed || !ready || !rig || name !== 'wave') return false;
    reset();
    if (reduced) return false;
    const epoch = ++actionEpoch;
    actionPlaying = true;
    stage.classList.add('is-performing', 'is-action');
    stage.dataset.state = 'action';
    updateInteractive();
    const completed = await actionMotion.run(GREETING_DURATION * 1000, p => {
      rig.render(sampleGreeting(p * GREETING_DURATION));
    });
    if (disposed || epoch !== actionEpoch) return false;
    stopAction();
    return completed;
  }
  function setSelected(id) {
    selected = anchorById.has(id) ? id : null;
    for (const [key, button] of buttons) button.classList.toggle('is-selected', key === selected);
  }
  async function focus(id) {
    const anchor = anchorById.get(id);
    if (!anchor || disposed || !ready) return false;
    stopAction();
    skipIntro();
    const epoch = ++focusEpoch;
    focused = true;
    restoring = false;
    stage.classList.add('is-focused');
    stage.dataset.state = 'focusing';
    setSelected(id);
    updateInteractive();
    const from = { ...cameraPose };
    // Approach the physical stitch first, hold it sharp, then hand over to glass.
    // At 1200ms total this leaves 160ms to see the enlarged embroidery before blur.
    const completed = await cameraMotion.run(reduced ? 0 : 1200, p => {
      const target = embroideryCamera(anchor, artSize);
      const approach = easeInOut(clamp(p / .65, 0, 1));
      setCamera({ x: lerp(from.x, target.x, approach), y: lerp(from.y, target.y, approach), scale: lerp(from.scale, target.scale, approach) });
      options.onTransitionProgress?.(clamp((p - (940 / 1200)) / (260 / 1200), 0, 1));
    });
    if (disposed || epoch !== focusEpoch) return false;
    if (completed) stage.dataset.state = 'focused';
    return completed;
  }
  async function restore() {
    if (disposed) return false;
    const epoch = ++focusEpoch;
    skipIntro();
    const from = { ...cameraPose };
    focused = false;
    restoring = true;
    stage.classList.remove('is-focused');
    stage.dataset.state = 'restoring';
    setSelected(null);
    options.onTransitionProgress?.(0);
    updateInteractive();
    const completed = await cameraMotion.run(reduced ? 0 : 620, p => {
      const eased = easeOut(p);
      setCamera({ x: lerp(from.x, 0, eased), y: lerp(from.y, 0, eased), scale: lerp(from.scale, 1, eased) });
    });
    if (disposed || epoch !== focusEpoch) return false;
    restoring = false;
    if (completed) stage.dataset.state = 'idle';
    updateInteractive();
    return completed;
  }
  function reset() {
    if (disposed) return;
    stopAction();
    ++focusEpoch;
    cameraMotion.cancel();
    skipIntro();
    focused = false;
    restoring = false;
    stage.classList.remove('is-focused');
    setSelected(null);
    setCamera({ ...HOME });
    options.onTransitionProgress?.(0);
    updateInteractive();
  }
  function setReducedMotion(value) {
    reduced = !!value;
    stage.classList.toggle('is-reduced', reduced);
    if (reduced) {
      stopAction();
      skipIntro();
      cameraMotion.finish();
      stage.style.setProperty('--pointer-x', '0px');
      stage.style.setProperty('--pointer-y', '0px');
      stage.style.setProperty('--pointer-lean', '0deg');
    }
    syncIdleMotion();
  }
  let loadHandled = false;
  async function loaded() {
    if (disposed || loadHandled) return;
    loadHandled = true;
    try { await image.decode(); } catch { /* onload still establishes usable pixels. */ }
    if (disposed) return;
    aspect = image.naturalWidth / image.naturalHeight || aspect;
    resize();
    ready = true;
    stage.classList.add('is-ready');
    stage.dataset.state = 'idle';
    options.onReady?.();
    updateInteractive();
    // The main illustration and all reading stay usable even if the optional
    // motion texture fails or stalls. A late asset must not interrupt reading.
    const beganAt = view.performance.now();
    cleanReady.then(available => {
      if (disposed) return;
      if (!available) { options.onIntroEnd?.(); return; }
      try { rig = createIllustrationRig(rigCanvas, image, cleanImage); } catch { return; }
      if (options.intro !== false && canInteract() && view.performance.now() - beganAt < 1800) replayIntro();
      else options.onIntroEnd?.();
    });
  }
  on(image, 'load', loaded);
  on(image, 'error', () => { if (!disposed) { stage.dataset.state = 'error'; options.onError?.(); } });
  image.src = options.imageSrc || './assets/character-illustrated-v1.png';
  // The expression layer is optional: a missing or undecodable frame never
  // blocks the character, its entrance, or the embroidered navigation.
  const blinkSrc = options.blinkSrc === false ? null : (options.blinkSrc || './assets/character-blink-v1.png');
  if (blinkSrc) {
    const [firstEye] = eyeImages;
    on(firstEye, 'load', async () => {
      try { await Promise.all(eyeImages.map(eye => eye.decode())); } catch { return; }
      if (disposed) return;
      blinkReady = true;
      syncIdleMotion();
    });
    for (const eye of eyeImages) {
      on(eye, 'error', () => { blinkReady = false; syncIdleMotion(); });
      eye.src = blinkSrc;
    }
  }
  if (image.complete && image.naturalWidth) queueMicrotask(loaded);
  resize();
  updateInteractive();

  return {
    focus, restore, reset, setSelected, skipIntro, replayIntro, playAction, setReducedMotion,
    setInteractive(value) { interactive = !!value; if (!interactive && actionPlaying) stopAction(); updateInteractive(); },
    setOcclusion() {},
    setLabels(next) {
      labels = { ...next };
      for (const [id, button] of buttons) button.setAttribute('aria-label', labels[id] || id);
      stage.setAttribute('aria-label', container.getAttribute('aria-label') || 'Character');
      if (hover) showHover(hover, buttons.get(hover));
    },
    focusHome() { if (!disposed) stage.focus({ preventScroll: true }); },
    dispose() {
      if (disposed) return;
      disposed = true;
      ++focusEpoch;
      ++introEpoch;
      cameraMotion.cancel();
      introMotion.cancel();
      actionMotion.cancel();
      blinkMotion.dispose();
      observer.disconnect();
      listeners.forEach(remove => remove());
      options.onHover?.(null);
      stage.remove();
    },
  };
}
