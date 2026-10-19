import { deskPropLayout } from './desk-prop-layout.js';
import { initDeskF1 } from './desk-f1.js';
import { initDeskCoffee } from './desk-coffee.js';
import { initDeskGames } from './desk-games.js';

export function initDeskExtras({ panels, chat }) {
  function object(selector, name) {
    const trigger = document.querySelector(selector);
    const { bounds: b, clip } = deskPropLayout.props[name];
    for (const key of ['left', 'top', 'width', 'height']) trigger.style[key] = `${b[key]}%`;
    trigger.style.clipPath = `polygon(${clip.map(([x,y]) => `${x}% ${y}%`).join(',')})`;
    return { trigger, focusQuad: [[b.left,b.top],[b.right,b.top],[b.right,b.bottom],[b.left,b.bottom]], panels };
  }
  const f1 = initDeskF1(object('#f1-car', 'f1-car'));
  const coffee = initDeskCoffee(object('#coffee-cup', 'coffee'));
  const games = initDeskGames(object('#games-switch', 'switch-controller'));
  const modules = [f1, coffee, games];
  const cleanups = ['keyboard', 'mouse'].map(name => {
    const { trigger } = object(`#chat-${name}`, name);
    trigger.dataset.panelShortcut = 'chat';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'desk-chat-dialog');
    trigger.setAttribute('aria-expanded', 'false');
    const unbind = panels.bindObject(trigger, name === 'keyboard' ? '键盘 · 与 Kai 聊聊' : '鼠标 · 与 Kai 聊聊');
    // The monitor's existing chat instance also owns its original focus target.
    trigger.addEventListener('click', chat.open);
    return () => { trigger.removeEventListener('click', chat.open); unbind(); };
  });
  // These two introductions exceed 30 characters and also belong in the toolbar.
  for (const [id, module] of [['f1', f1], ['games', games]]) {
    const shortcut = document.querySelector(`#open-${id}`);
    shortcut.addEventListener('click', module.open);
    cleanups.push(() => shortcut.removeEventListener('click', module.open));
  }
  return { destroy() { cleanups.forEach(fn => fn()); modules.forEach(module => module.destroy()); } };
}
