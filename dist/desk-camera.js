/**
 * Image-space camera for the desk scene.
 *
 * Usage: frame must be an absolute child of viewport, positioned left:50%;
 * top:50%. Its images and physical-object hotspots use frame-relative positions.
 * The camera owns frame width/height/transform, not hotspot or keyboard behavior.
 * viewport must clip overflow; pointer gestures set its .is-panning class.
 * Call resize() after layout changes, reset() for the full scene, destroy() on exit.
 * getState() returns a copy, including normalizedCenter and viewport-local bounds.
 * focus(percentQuad, options) saves the current view and frames a projected screen.
 * restore(options) returns to that view. Both, and animateTo(view, options), resolve
 * true on completion or false when a gesture, resize or newer animation interrupts.
 *
 * Cover-fit, camera constraints and anchored zoom adapted from:
 * https://github.com/EdwinjJ1/personal-website/blob/1e5334ac2efdb7b0bf5b2e10f3e0f465064f900d/002/site/js/geometry.js
 * Copyright (c) 2025-2026 Evan Lin. MIT; full notice:
 * ./licenses/evan-personal-website-MIT.txt
 */

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const MAX_ZOOM = 5;
const DRAG_THRESHOLD = 6;

export function createDeskCamera({ viewport, frame, sourceWidth = 1586, sourceHeight = 992, onChange = () => {},
  reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches }) {
  if (!viewport || !frame) throw new TypeError('Desk camera requires viewport and frame elements.');
  if (!(sourceWidth > 0 && sourceHeight > 0 && Number.isFinite(sourceWidth) && Number.isFinite(sourceHeight))) {
    throw new RangeError('Desk camera source dimensions must be finite positive numbers.');
  }

  const saved = {
    width: frame.style.width, height: frame.style.height, transform: frame.style.transform,
    touchAction: viewport.style.touchAction, userSelect: viewport.style.userSelect,
  };
  const pointers = new Map();
  const listeners = [];
  let rect = viewport.getBoundingClientRect();
  let view = { cx: sourceWidth / 2, cy: sourceHeight / 2, zoom: 1 };
  let gesture = null;
  let moved = false;
  let suppressClick = false;
  let suppressUntil = 0;
  let destroyed = false;
  let animation = null;
  let restoreView = null;
  let focusVersion = 0;
  const prefersReduced = () => typeof reducedMotion === 'function' ? reducedMotion() : reducedMotion;

  viewport.style.touchAction = 'none';
  viewport.style.userSelect = 'none';

  const dimensions = () => ({ width: rect.width, height: rect.height });
  const baseScale = () => Math.max(rect.width / sourceWidth, rect.height / sourceHeight) || 1;
  const scale = () => baseScale() * view.zoom;
  const local = point => ({ x: point.x - rect.left, y: point.y - rect.top });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function constrain(next) {
    const zoom = clamp(Number.isFinite(next.zoom) ? next.zoom : 1, 1, MAX_ZOOM);
    if (!(rect.width > 0 && rect.height > 0)) return { cx: sourceWidth / 2, cy: sourceHeight / 2, zoom };
    const currentScale = baseScale() * zoom;
    const halfWidth = rect.width / (2 * currentScale);
    const halfHeight = rect.height / (2 * currentScale);
    return {
      cx: clamp(Number.isFinite(next.cx) ? next.cx : sourceWidth / 2, halfWidth, sourceWidth - halfWidth),
      cy: clamp(Number.isFinite(next.cy) ? next.cy : sourceHeight / 2, halfHeight, sourceHeight - halfHeight),
      zoom,
    };
  }

  function getState() {
    const currentScale = scale();
    const width = sourceWidth * currentScale;
    const height = sourceHeight * currentScale;
    return {
      ...view,
      scale: currentScale,
      coverScale: baseScale(),
      normalizedCenter: { x: view.cx / sourceWidth, y: view.cy / sourceHeight },
      viewport: dimensions(),
      source: { width: sourceWidth, height: sourceHeight },
      imageBounds: {
        left: rect.width / 2 - view.cx * currentScale,
        top: rect.height / 2 - view.cy * currentScale,
        width,
        height,
      },
      dragging: moved && pointers.size > 0,
    };
  }

  function apply(next = view) {
    if (destroyed) return;
    view = constrain(next);
    const currentScale = scale();
    frame.style.width = `${sourceWidth * currentScale}px`;
    frame.style.height = `${sourceHeight * currentScale}px`;
    frame.style.transform = `translate(${-view.cx * currentScale}px, ${-view.cy * currentScale}px)`;
    onChange(getState());
  }

  function cancelAnimation() {
    if (!animation) return;
    cancelAnimationFrame(animation.frame);
    const previous = animation;
    animation = null;
    previous.resolve(false);
  }

  function animateTo(next, { duration = 650 } = {}) {
    cancelAnimation();
    if (destroyed) return Promise.resolve(false);
    const target = constrain({ ...view, ...next });
    if (prefersReduced() || !Number.isFinite(duration) || duration <= 0) {
      apply(target);
      rebaseGesture();
      return Promise.resolve(true);
    }
    const from = { ...view };
    return new Promise(resolve => {
      const running = { frame: 0, start: null, resolve };
      animation = running;
      function step(now) {
        if (animation !== running) return;
        running.start ??= now;
        const progress = prefersReduced() ? 1 : clamp((now - running.start) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        apply({ cx: from.cx + (target.cx - from.cx) * eased,
          cy: from.cy + (target.cy - from.cy) * eased,
          zoom: from.zoom * Math.pow(target.zoom / from.zoom, eased) });
        if (progress === 1) {
          animation = null;
          rebaseGesture();
          resolve(true);
        } else running.frame = requestAnimationFrame(step);
      }
      running.frame = requestAnimationFrame(step);
    });
  }

  function focus(quad, { padding = 1.25, duration = 650, maxZoom = MAX_ZOOM, anchor = { x: 0.5, y: 0.5 } } = {}) {
    if (destroyed) return Promise.resolve(false);
    if (!Array.isArray(quad) || quad.length !== 4 || quad.some(point => !Array.isArray(point)
      || point.length !== 2 || point.some(value => !Number.isFinite(value)))) {
      throw new TypeError('Desk focus requires four screen corners in percentages.');
    }
    const xs = quad.map(point => point[0] * sourceWidth / 100);
    const ys = quad.map(point => point[1] * sourceHeight / 100);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    if (right <= left || bottom <= top || !Number.isFinite(padding) || padding < 1 || !Number.isFinite(maxZoom) || maxZoom < 1) {
      throw new RangeError('Desk focus requires a nonempty screen and padding of at least one.');
    }
    if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)
      || anchor.x <= 0 || anchor.x >= 1 || anchor.y <= 0 || anchor.y >= 1) {
      throw new RangeError('Desk focus anchor must be inside the normalized viewport.');
    }
    rect = viewport.getBoundingClientRect();
    focusVersion++;
    restoreView ??= { ...view };
    const availableWidth = rect.width * 2 * Math.min(anchor.x, 1 - anchor.x);
    const availableHeight = rect.height * 2 * Math.min(anchor.y, 1 - anchor.y);
    const zoom = clamp(Math.min(availableWidth / ((right - left) * padding), availableHeight / ((bottom - top) * padding)) / baseScale(), 1, Math.min(maxZoom, MAX_ZOOM));
    const targetScale = baseScale() * zoom;
    return animateTo({ cx: (left + right) / 2 + (0.5 - anchor.x) * rect.width / targetScale,
      cy: (top + bottom) / 2 + (0.5 - anchor.y) * rect.height / targetScale, zoom }, { duration });
  }

  function restore(options = {}) {
    if (!restoreView) return Promise.resolve(false);
    rect = viewport.getBoundingClientRect();
    const destination = restoreView;
    const version = focusVersion;
    // Keep the original destination if the visitor reopens while returning.
    // A newer focus must not save an intermediate animation frame as its home.
    return animateTo(destination, options).then(completed => {
      if (completed && restoreView === destination && focusVersion === version) restoreView = null;
      return completed;
    });
  }

  // Rebase after a finger is added/lifted so the following movement cannot jump.
  function rebaseGesture() {
    const points = [...pointers.values()];
    if (points.length >= 2) {
      const [a, b] = points;
      gesture = { type: 'pinch', center: local(midpoint(a, b)), distance: Math.max(distance(a, b), 1), view: { ...view } };
    } else if (points.length === 1) {
      gesture = { type: 'pan', start: local(points[0]), view: { ...view } };
    } else {
      gesture = null;
    }
  }

  function resize() {
    if (destroyed) return;
    cancelAnimation();
    rect = viewport.getBoundingClientRect();
    apply();
    rebaseGesture();
  }

  function reset() {
    if (destroyed) return;
    cancelAnimation();
    restoreView = null;
    rect = viewport.getBoundingClientRect();
    apply({ cx: sourceWidth / 2, cy: sourceHeight / 2, zoom: 1 });
    rebaseGesture();
  }

  function begin(event) {
    if (event.target.closest('[data-scene-interactive]')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelAnimation();
    rect = viewport.getBoundingClientRect();
    if (pointers.size === 0) {
      moved = false;
      suppressClick = false;
    }
    // Capture on the original button/element. Capturing on viewport immediately
    // would retarget pointerup and prevent an ordinary native button click.
    const captureTarget = event.target?.setPointerCapture ? event.target : viewport;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, captureTarget });
    try { captureTarget.setPointerCapture(event.pointerId); } catch { /* Pointer already cancelled. */ }
    if (pointers.size >= 2) {
      moved = true;
      viewport.classList.add('is-panning');
    }
    rebaseGesture();
  }

  function move(event) {
    const point = pointers.get(event.pointerId);
    if (!point || !gesture) return;
    point.x = event.clientX;
    point.y = event.clientY;
    const points = [...pointers.values()];
    if (points.length >= 2 && gesture.type === 'pinch') {
      event.preventDefault();
      const [a, b] = points;
      const center = local(midpoint(a, b));
      const zoom = clamp(gesture.view.zoom * distance(a, b) / gesture.distance, 1, MAX_ZOOM);
      const previousScale = baseScale() * gesture.view.zoom;
      const nextScale = baseScale() * zoom;
      const anchorX = gesture.view.cx + (gesture.center.x - rect.width / 2) / previousScale;
      const anchorY = gesture.view.cy + (gesture.center.y - rect.height / 2) / previousScale;
      apply({
        cx: anchorX - (center.x - rect.width / 2) / nextScale,
        cy: anchorY - (center.y - rect.height / 2) / nextScale,
        zoom,
      });
      return;
    }
    if (points.length === 1 && gesture.type === 'pan') {
      const current = local(points[0]);
      const dx = current.x - gesture.start.x;
      const dy = current.y - gesture.start.y;
      if (!moved && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
      moved = true;
      viewport.classList.add('is-panning');
      event.preventDefault();
      const currentScale = baseScale() * gesture.view.zoom;
      apply({ ...gesture.view, cx: gesture.view.cx - dx / currentScale, cy: gesture.view.cy - dy / currentScale });
    }
  }

  function end(event) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    pointers.delete(event.pointerId);
    if (moved) {
      suppressClick = true;
      suppressUntil = performance.now() + 700;
    }
    try {
      if (point.captureTarget.hasPointerCapture(event.pointerId)) point.captureTarget.releasePointerCapture(event.pointerId);
    } catch { /* Element was removed or pointer was cancelled. */ }
    if (pointers.size === 0) {
      moved = false;
      viewport.classList.remove('is-panning');
    }
    rebaseGesture();
  }

  function preventDraggedClick(event) {
    // Keyboard / assistive activation must still work immediately after a drag.
    const keyboardActivation = event.detail === 0 && !event.pointerType;
    if (keyboardActivation || !suppressClick || performance.now() > suppressUntil) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressClick = false;
  }

  function wheel(event) {
    if (event.target.closest('[data-scene-interactive]')) return;
    cancelAnimation();
    event.preventDefault();
    rect = viewport.getBoundingClientRect();
    const point = local({ x: event.clientX, y: event.clientY });
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
    const zoom = clamp(view.zoom * Math.exp(clamp(-delta * 0.0016, -2, 2)), 1, MAX_ZOOM);
    const oldScale = scale();
    const newScale = baseScale() * zoom;
    const imageX = view.cx + (point.x - rect.width / 2) / oldScale;
    const imageY = view.cy + (point.y - rect.height / 2) / oldScale;
    apply({ cx: imageX - (point.x - rect.width / 2) / newScale, cy: imageY - (point.y - rect.height / 2) / newScale, zoom });
    rebaseGesture();
  }

  function listen(target, type, listener, options) {
    target.addEventListener(type, listener, options);
    listeners.push(() => target.removeEventListener(type, listener, options));
  }

  listen(viewport, 'pointerdown', begin);
  listen(viewport, 'pointermove', move, { passive: false });
  listen(viewport, 'pointerup', end);
  listen(viewport, 'pointercancel', end);
  listen(viewport, 'lostpointercapture', end);
  listen(viewport, 'click', preventDraggedClick, true);
  listen(viewport, 'wheel', wheel, { passive: false });
  listen(viewport, 'dragstart', event => event.preventDefault());
  listen(window, 'resize', resize);
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    const next = viewport.getBoundingClientRect();
    // focus()/restore() already read layout after opening a responsive panel.
    // Do not cancel that new transition for the same queued resize notification.
    if (next.width !== rect.width || next.height !== rect.height || next.left !== rect.left || next.top !== rect.top) resize();
  }) : null;
  observer?.observe(viewport);
  apply();

  function destroy() {
    if (destroyed) return;
    cancelAnimation();
    restoreView = null;
    destroyed = true;
    listeners.forEach(remove => remove());
    observer?.disconnect();
    for (const [pointerId, point] of pointers) {
      try { if (point.captureTarget.hasPointerCapture(pointerId)) point.captureTarget.releasePointerCapture(pointerId); } catch { /* Already detached. */ }
    }
    pointers.clear();
    viewport.classList.remove('is-panning');
    viewport.style.touchAction = saved.touchAction;
    viewport.style.userSelect = saved.userSelect;
    frame.style.width = saved.width;
    frame.style.height = saved.height;
    frame.style.transform = saved.transform;
  }

  return { reset, resize, getState, focus, restore, animateTo, destroy };
}
