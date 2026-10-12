/* Synchronous head bootstrap: load theme-registry.js immediately before this
 * script (no async/defer) so the selected UI tokens exist before first paint. */
(() => {
  'use strict';
  const registry = globalThis.KaiUIThemeRegistry;
  const root = globalThis.document?.documentElement;
  if (!registry || !root) return;
  let id = registry.defaultThemeId;
  try {
    const stored = globalThis.localStorage?.getItem(registry.storageKey);
    if (registry.isThemeId(stored)) id = stored;
  } catch { /* Storage is optional, including browsers that throw on access. */ }
  const theme = registry.getTheme(id);
  root.dataset.uiTheme = theme.themeId;
  for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(name, value);
})();
