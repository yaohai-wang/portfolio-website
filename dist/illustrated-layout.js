// Coordinates refer to the uncropped illustration, including transparent margins.
// Keep these anchors with the artwork so zoom, pointer, and keyboard targets agree.
export const EMBROIDERY_ANCHORS = Object.freeze([
  { id: 'huawei-ai-support', x: 388 / 1024, y: 449 / 1536 },
  { id: 'dream-home', x: 589 / 1024, y: 449 / 1536 },
  { id: 'nutrition-agent', x: 615 / 1024, y: 607 / 1536 },
  { id: 'science-tokyo', x: 378 / 1024, y: 642 / 1536 },
  { id: 'architecture-research', x: 355 / 1024, y: 1040 / 1536 },
  { id: 'cooking-food', x: 642 / 1024, y: 1033 / 1536 },
  { id: 'travel', x: 744 / 1024, y: 687 / 1536 },
  { id: 'f1', x: 296 / 1024, y: 526 / 1536 },
  { id: 'intj', x: 743 / 1024, y: 763 / 1536 },
].map(anchor => Object.freeze(anchor)));

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const easeInOut = value => value < .5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2;
export const easeOut = value => 1 - (1 - value) ** 3;

export function fitIllustration(width, height, aspect = 2 / 3) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 2 / 3;
  const availableWidth = Math.max(1, width - (width < 500 ? 20 : 40));
  const availableHeight = Math.max(1, height - (height < 450 ? 12 : 28));
  const artWidth = Math.min(availableWidth, availableHeight * safeAspect, 680);
  return { width: artWidth, height: artWidth / safeAspect };
}

export function embroideryCamera(anchor, art, zoom = 3.7) {
  return {
    x: (0.5 - anchor.x) * art.width * zoom,
    y: (0.5 - anchor.y) * art.height * zoom,
    scale: zoom,
  };
}

// Touch areas may grow beyond the physical stitches. Separate those larger
// invisible boxes while the focus rings and zoom keep pointing to the artwork.
export function embroideryHitTargets(anchors, art, size = 44) {
  const targets = anchors.map(anchor => ({ id: anchor.id, x: anchor.x * art.width, y: anchor.y * art.height, originX: anchor.x * art.width, originY: anchor.y * art.height }));
  const distance = size + 2;
  for (let pass = 0; pass < 24; pass++) {
    let changed = false;
    for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
      const a = targets[i], b = targets[j], dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) >= distance || Math.abs(dy) >= distance) continue;
      const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      const separation = axis === 'x' ? dx : dy;
      const amount = (distance - Math.abs(separation)) / 2 + .01;
      const direction = separation < 0 ? -1 : 1;
      a[axis] -= amount * direction;
      b[axis] += amount * direction;
      changed = true;
    }
    if (!changed) break;
  }
  return targets.map(target => ({ ...target, shiftX: target.x - target.originX, shiftY: target.y - target.originY }));
}

// One owner per animation channel. A superseded transition always resolves false,
// so awaiting callers can leave their loading state instead of waiting forever.
export function createMotionController({ now, requestFrame, cancelFrame }) {
  let active = null;
  function cancel() {
    if (!active) return;
    const previous = active;
    active = null;
    cancelFrame(previous.frame);
    previous.resolve(false);
  }
  function finish() {
    if (!active) return;
    const previous = active;
    active = null;
    cancelFrame(previous.frame);
    previous.update(1);
    previous.resolve(true);
  }
  function run(duration, update) {
    cancel();
    if (duration <= 0) {
      update(1);
      return Promise.resolve(true);
    }
    return new Promise(resolve => {
      const task = { start: now(), frame: null, resolve, update };
      active = task;
      update(0);
      const step = timestamp => {
        if (active !== task) return;
        const progress = clamp((timestamp - task.start) / duration, 0, 1);
        update(progress);
        if (active !== task) return;
        if (progress === 1) {
          active = null;
          resolve(true);
        } else task.frame = requestFrame(step);
      };
      task.frame = requestFrame(step);
    });
  }
  return { run, cancel, finish, get running() { return active !== null; } };
}
