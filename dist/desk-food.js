import { subscribe } from './ui/theme-provider.js';

// Copy and lettering approved in food-design-preview.html; no extra biography.
const COPY = ['爱吃爱喝！', '天天吃天天喝！'];

export function initDeskFood({ trigger, drinkTrigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'food-dialog';
  dialog.setAttribute('aria-label', '爱吃爱喝');
  const stage = document.createElement('div');
  stage.className = 'food-stage';
  const burst = document.createElement('div');
  burst.className = 'food-burst';
  burst.setAttribute('aria-hidden', 'true');
  const words = document.createElement('p');
  words.className = 'food-words';
  const lines = COPY.map((text, index) => {
    const line = document.createElement('span');
    line.className = index ? 'second' : 'first';
    words.append(line);
    return line;
  });
  stage.append(burst, words);
  dialog.append(stage);

  const unsubscribe = subscribe(({ themeId }) => {
    lines.forEach((line, index) => {
      const text = COPY[index];
      line.replaceChildren();
      if (themeId === 'comic') {
        line.removeAttribute('aria-label');
        line.textContent = text;
        return;
      }
      line.setAttribute('aria-label', text);
      for (const character of text) {
        const glyph = document.createElement('i');
        glyph.className = 'glyph';
        glyph.textContent = character;
        glyph.setAttribute('aria-hidden', 'true');
        line.append(glyph);
      }
    });
  }, { immediate: true });

  // Both physical objects share one dialog and camera target. The controller
  // also synchronizes this secondary trigger's expanded state and return focus.
  drinkTrigger.dataset.panelShortcut = 'food';
  drinkTrigger.setAttribute('aria-haspopup', 'dialog');
  const unbindDrink = panels.bindObject(drinkTrigger, 'Kai / 爱吃爱喝');
  const panel = panels.bindPanel({ id: 'food', label: 'Kai / 爱吃爱喝', dialog, trigger, quad: focusQuad });
  trigger.addEventListener('click', panel.open);
  drinkTrigger.addEventListener('click', panel.open);

  return { open: panel.open, close: panel.close, destroy() {
    unsubscribe(); panel.destroy(); unbindDrink(); dialog.remove();
    trigger.removeEventListener('click', panel.open);
    drinkTrigger.removeEventListener('click', panel.open);
  } };
}
