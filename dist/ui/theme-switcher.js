import { themeRegistry, subscribe, setTheme } from './theme-provider.js';

/** Multiple views of one provider, including native-dialog top-layer controls. */
export function mountThemeSwitcher(host) {
  host.classList.add('ui-universe-switcher');
  host.setAttribute('aria-label', '选择平行宇宙整体风格');
  const buttons = themeRegistry.themes.map(theme => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ui-universe-button';
    button.dataset.themeId = theme.themeId;
    button.style.setProperty('--swatch', theme.swatch);
    button.setAttribute('aria-label', `${theme.universeId} · ${theme.displayName}`);
    button.title = `${theme.universeId} · ${theme.displayName}`;
    const swatch = document.createElement('span');
    swatch.className = 'ui-universe-swatch'; swatch.setAttribute('aria-hidden','true');
    button.append(swatch);
    button.addEventListener('click', () => setTheme(theme.themeId));
    host.append(button);
    return button;
  });
  const unsubscribe = subscribe(theme => {
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeId === theme.themeId)));
    host.dataset.currentUniverse = theme.universeId;
  }, {immediate:true});
  host.addEventListener('keydown', event => {
    const index = buttons.indexOf(event.target);
    if (index < 0 || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus(); buttons[next].click();
  });
  return {destroy(){unsubscribe(); buttons.forEach(button => button.remove());}};
}

export function createThemeDock() {
  const dock = document.createElement('nav');
  dock.className = 'ui-universe-dock';
  mountThemeSwitcher(dock);
  return dock;
}

// A modal makes all outside UI inert. Put a synchronized view at the same
// fixed bottom position *inside* its top layer, without moving any business DOM.
export function installModalSwitchers() {
  const mounted = new WeakSet();
  const scan = () => {
    document.querySelectorAll('dialog, #detail-panel').forEach(dialog => {
      if (dialog.classList.contains('desk-panel') || mounted.has(dialog)) return;
      const dock = createThemeDock(); dock.classList.add('ui-modal-switcher');
      dialog.append(dock); mounted.add(dialog);
    });
    const modalOpen = Boolean(document.querySelector('dialog:modal, #detail-panel:not([hidden])'));
    document.body.classList.toggle('ui-modal-open', modalOpen);
  };
  const observer = new MutationObserver(scan);
  observer.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['open','hidden']});
  scan();
  return () => observer.disconnect();
}
