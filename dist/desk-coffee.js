import { subscribe } from './ui/theme-provider.js';

const COPY = ['最喜欢拿铁 ☕', '也很喜欢乌龙茶 🍵'];

export function initDeskCoffee({ trigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  // Reuse the approved food module's typography and its five theme variants.
  dialog.className = 'food-dialog coffee-dialog';
  dialog.setAttribute('aria-label', '咖啡与茶');
  dialog.innerHTML = '<div class="food-stage"><div class="food-burst" aria-hidden="true"></div><p class="food-words"><span class="first"></span><span class="second"></span></p></div>';
  const lines = [...dialog.querySelectorAll('.food-words > span')];
  const unsubscribe = subscribe(({ themeId }) => {
    lines.forEach((line, index) => {
      const text = COPY[index];
      line.replaceChildren();
      if (themeId === 'comic') { line.removeAttribute('aria-label'); line.textContent = text; return; }
      line.setAttribute('aria-label', text);
      for (const character of text) {
        const glyph = document.createElement('i');
        glyph.className = 'glyph'; glyph.textContent = character;
        glyph.setAttribute('aria-hidden', 'true'); line.append(glyph);
      }
    });
  }, { immediate: true });
  const panel = panels.bindPanel({ id: 'coffee', label: '咖啡与茶', dialog, trigger, quad: focusQuad });
  trigger.addEventListener('click', panel.open);
  return { open: panel.open, close: panel.close, destroy() {
    unsubscribe(); trigger.removeEventListener('click', panel.open);
    panel.destroy(); dialog.remove();
  } };
}
