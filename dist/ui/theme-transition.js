import { subscribe } from './theme-provider.js';

/** UI decorations only: no scene nodes, filters, captures, routes or requests. */
export function initThemeTransition() {
  const root = document.documentElement;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  const clear = () => { clearTimeout(timer); root.classList.remove('ui-glitch-active','ui-theme-fade'); };
  const unsubscribe = subscribe(() => {
    clear();
    const reduced = media.matches || root.classList.contains('reduce-motion') || document.body.classList.contains('reduce-motion');
    // Reset the small UI animation on repeated selection; the latest provider
    // state is committed synchronously, so an old timer cannot restore a theme.
    void root.offsetWidth;
    root.classList.add(reduced ? 'ui-theme-fade' : 'ui-glitch-active');
    timer = setTimeout(clear, reduced ? 120 : 600);
  });
  media.addEventListener('change', clear);
  return () => {clear(); unsubscribe(); media.removeEventListener('change',clear);};
}
