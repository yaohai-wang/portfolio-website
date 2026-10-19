/** Five camera-matched renders, coupled to the same UI theme selection. Keep
 * every URL literal so the static build checker verifies all ten assets. */
export const deskSceneThemes = Object.freeze({
  comic: Object.freeze({label:'Comic', scene:new URL('./assets/desk-f1-120/scenes/comic-f1.png', import.meta.url).href, window:new URL('./assets/desk-f1-120/windows/comic-f1.png', import.meta.url).href}),
  cyberpunk: Object.freeze({label:'Cyberpunk', scene:new URL('./assets/desk-f1-120/scenes/cyberpunk-f1.png', import.meta.url).href, window:new URL('./assets/desk-f1-120/windows/cyberpunk-f1.png', import.meta.url).href}),
  pixel: Object.freeze({label:'Pixel', scene:new URL('./assets/desk-f1-120/scenes/pixel-f1.png', import.meta.url).href, window:new URL('./assets/desk-f1-120/windows/pixel-f1.png', import.meta.url).href}),
  blueprint: Object.freeze({label:'Blueprint', scene:new URL('./assets/desk-f1-120/scenes/blueprint-f1.png', import.meta.url).href, window:new URL('./assets/desk-f1-120/windows/blueprint-f1.png', import.meta.url).href}),
  retro: Object.freeze({label:'Retro Computer', scene:new URL('./assets/desk-f1-120/scenes/retro-f1.png', import.meta.url).href, window:new URL('./assets/desk-f1-120/windows/retro-f1.png', import.meta.url).href}),
});

export const deskWindowMask = new URL('./assets/desk-current/window-alpha.png', import.meta.url).href;

/** Bound both offscreen and permanent-node decode; cancellation only abandons
 * presentation, leaving reusable offscreen cache requests available. */
export async function waitForSceneDecode(image, {timeoutMs = 20000, signal} = {}) {
  let timer, abort;
  try {
    const cancelled = new Promise((_, reject) => {
      abort = () => reject(new DOMException('Scene presentation cancelled', 'AbortError'));
      if (signal?.aborted) abort();
      else signal?.addEventListener('abort', abort, {once:true});
    });
    await Promise.race([
      image.decode(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Scene image timed out')), timeoutMs); }),
      cancelled,
    ]);
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Scene image is empty');
    return image;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}

/** Decode an offscreen image before putting either half of a pair on screen. */
export async function decodeSceneImage(src, {imageFactory = () => new Image(), timeoutMs = 20000} = {}) {
  const image = imageFactory();
  image.decoding = 'async';
  image.src = src;
  return waitForSceneDecode(image, {timeoutMs});
}

/** Owns only image-pair loading. No camera, module, focus or business API access.
 * Both offscreen decode and the final DOM decode use a revision guard: a slow
 * earlier choice can never reveal itself over the latest selected theme. */
export function createSceneThemeController({
  themes = deskSceneThemes,
  loadImage = decodeSceneImage,
  present = () => {},
  prepare = () => {},
  onState = () => {},
  scheduleIdle = callback => globalThis.requestIdleCallback ? requestIdleCallback(callback, {timeout:3000}) : setTimeout(callback, 1200),
  cancelIdle = handle => globalThis.cancelIdleCallback ? cancelIdleCallback(handle) : clearTimeout(handle),
} = {}) {
  const cache = new Map();
  let revision = 0, selected = null, disposed = false, idleHandle = null, warmStarted = false, activeDecode = null;
  let state = Object.freeze({status:'idle', themeId:null});
  const valid = id => typeof id === 'string' && Object.hasOwn(themes, id);
  function publish(status, themeId, error) {
    state = Object.freeze({status, themeId, ...(error ? {error} : {})});
    onState(state);
  }
  function preload(themeId) {
    if (disposed || !valid(themeId)) return Promise.resolve(null);
    if (cache.has(themeId)) return cache.get(themeId);
    const theme = themes[themeId];
    const promise = Promise.all([loadImage(theme.scene), loadImage(theme.window)])
      .then(([sceneImage, windowImage]) => Object.freeze({themeId, ...theme, sceneImage, windowImage}))
      .catch(error => { if (cache.get(themeId) === promise) cache.delete(themeId); throw error; });
    cache.set(themeId, promise);
    return promise;
  }
  function warmCache() {
    if (disposed || warmStarted) return;
    warmStarted = true;
    const queue = Object.keys(themes).filter(id => id !== selected);
    const next = () => {
      if (disposed || !queue.length) return;
      idleHandle = scheduleIdle(() => {
        idleHandle = null;
        if (disposed) return;
        // Background failures stay invisible and remain retryable when selected.
        void preload(queue.shift()).catch(() => {}).finally(next);
      });
    };
    next();
  }
  async function select(themeId) {
    if (disposed) return {status:'disposed'};
    if (!valid(themeId)) return {status:'ignored'};
    const request = ++revision;
    activeDecode?.abort();
    const decode = activeDecode = new AbortController();
    selected = themeId;
    const isCurrent = () => !disposed && request === revision;
    // This notification is synchronous with the provider's UI commit, before
    // the browser paints: never leave an old room below a new UI palette.
    publish('loading', themeId);
    try {
      const [pair] = await Promise.all([preload(themeId), prepare()]);
      if (!isCurrent()) return {status:'stale'};
      await present(pair, isCurrent, {signal:decode.signal});
      if (!isCurrent()) return {status:'stale'};
      publish('ready', themeId);
      warmCache();
      return {status:'ready', themeId};
    } catch (error) {
      if (!isCurrent()) return {status:'stale'};
      cache.delete(themeId);
      publish('error', themeId, error);
      return {status:'error', themeId, error};
    }
  }
  function retry() {
    if (disposed || !selected) return Promise.resolve({status:disposed ? 'disposed' : 'ignored'});
    cache.delete(selected);
    return select(selected);
  }
  function dispose() {
    if (disposed) return;
    disposed = true; revision++; activeDecode?.abort();
    if (idleHandle !== null) cancelIdle(idleHandle);
    idleHandle = null; cache.clear();
  }
  return Object.freeze({select, retry, preload, getState:() => state, dispose});
}

/** Bind two permanent image nodes; the projection mask and camera remain owned
 * by the existing scene. `present` only assigns sources while the layer is hidden. */
export function mountDeskSceneThemes({layer, sceneImage, windowImage, status, message, retryButton, provider, ...options}) {
  const loadImage = options.loadImage ?? decodeSceneImage;
  let maskPromise;
  const prepareMask = () => maskPromise ??= loadImage(deskWindowMask).catch(error => {maskPromise = null; throw error;});
  const controller = createSceneThemeController({
    ...options,
    prepare:prepareMask,
    present: async (pair, isCurrent, {signal}) => {
      if (!isCurrent()) return;
      layer.dataset.sceneTheme = pair.themeId;
      sceneImage.src = pair.scene;
      windowImage.src = pair.window;
      const settings = {signal, timeoutMs:options.decodeTimeoutMs ?? 20000};
      await Promise.all([waitForSceneDecode(sceneImage, settings), waitForSceneDecode(windowImage, settings)]);
    },
    onState: state => {
      layer.dataset.sceneStatus = state.status;
      layer.dataset.requestedTheme = state.themeId;
      layer.hidden = state.status !== 'ready';
      layer.setAttribute('aria-busy', String(state.status === 'loading'));
      status.hidden = state.status === 'ready';
      retryButton.hidden = state.status !== 'error';
      const label = deskSceneThemes[state.themeId]?.label ?? state.themeId;
      message.textContent = state.status === 'error'
        ? `${label} 暂时未能载入。请重试，或选择其他风格。`
        : `正在切换为 ${label} 整体风格…`;
    },
  });
  const retry = () => { void controller.retry(); };
  retryButton.addEventListener('click', retry);
  const unsubscribe = provider.subscribe(theme => { void controller.select(theme.themeId); }, {immediate:true});
  return Object.freeze({
    ...controller,
    dispose() { unsubscribe(); retryButton.removeEventListener('click', retry); controller.dispose(); maskPromise = null; },
  });
}
