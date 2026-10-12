import './theme-registry.js';

export const themeRegistry = globalThis.KaiUIThemeRegistry;

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** A UI-only service. It never queries, replaces, focuses, or recreates content.
 *
 * getTheme(), setTheme(id), cycle(step) return the frozen theme definition.
 * Invalid setTheme IDs leave the current theme unchanged. Valid same-theme
 * calls may save the preference but never notify twice.
 * subscribe((theme, previous) => {}, { immediate: true }) returns an unsubscribe.
 * createThemeProvider is exported for isolated tests/embeds; the page should
 * normally use the singleton exports below. No storage/hash/network listeners
 * are installed, and transition timing belongs to a separate UI controller.
 */
export function createThemeProvider({
  root = globalThis.document?.documentElement ?? null,
  storage = browserStorage(),
  onError = error => {
    if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
    else console.error('UI theme subscriber failed:', error);
  },
} = {}) {
  const listeners = new Set();
  let id = root?.dataset.uiTheme;
  if (!themeRegistry.isThemeId(id)) {
    try { id = storage?.getItem(themeRegistry.storageKey); } catch { id = null; }
  }
  let current = themeRegistry.getTheme(id) ?? themeRegistry.getTheme(themeRegistry.defaultThemeId);
  let revision = 0;

  function apply(theme) {
    if (!root) return;
    root.dataset.uiTheme = theme.themeId;
    for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(name, value);
  }
  function notify(listener, theme, previous) {
    try { listener(theme, previous); } catch (error) { onError(error); }
  }
  apply(current);

  function getTheme() { return current; }
  function setTheme(nextId, { persist = true } = {}) {
    const next = themeRegistry.getTheme(nextId);
    if (!next) return current;
    if (persist) {
      try { storage?.setItem(themeRegistry.storageKey, next.themeId); } catch { /* Keep the page usable even if the preference cannot be saved. */ }
    }
    if (next === current) return current;
    const previous = current;
    current = next;
    const committedRevision = ++revision;
    apply(next);
    for (const listener of [...listeners]) {
      // A subscriber may deliberately select another theme. Never send a stale
      // outer notification after that nested update has already completed.
      if (revision !== committedRevision) break;
      if (listeners.has(listener)) notify(listener, next, previous);
    }
    return current;
  }
  function subscribe(listener, { immediate = false } = {}) {
    if (typeof listener !== 'function') throw new TypeError('Theme subscriber must be a function');
    listeners.add(listener);
    if (immediate) notify(listener, current, null);
    return () => listeners.delete(listener);
  }
  function cycle(step = 1) {
    if (!Number.isSafeInteger(step)) return current;
    const ids = themeRegistry.ids;
    const index = (ids.indexOf(current.themeId) + step % ids.length + ids.length) % ids.length;
    return setTheme(ids[index]);
  }
  return Object.freeze({ getTheme, setTheme, subscribe, cycle });
}

export const themeProvider = createThemeProvider();
export const { getTheme, setTheme, subscribe, cycle } = themeProvider;
