import { getTheme, subscribe } from './ui/theme-provider.js';

export function initDeskResearch({ trigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'research-dialog';
  dialog.setAttribute('aria-label', '我的研究');
  const frame = document.createElement('iframe');
  frame.className = 'research-frame';
  frame.title = '我的研究：五篇 PDF 文章';
  // Same-origin approved design, mounted once so closing the desk panel retains reading state.
  let loaded = false;
  const syncTheme = () => {
    if (loaded) frame.contentWindow.postMessage({ type: 'research-theme', theme: getTheme().themeId }, location.origin);
  };
  frame.addEventListener('load', () => { loaded = true; syncTheme(); });
  dialog.append(frame);
  const positionPanel = () => {
    const buttons = [...document.querySelectorAll('#desk-app .masthead button')].filter(button => button.getClientRects().length);
    dialog.style.setProperty('--research-panel-top', `${Math.ceil(Math.max(60, ...buttons.map(button => button.getBoundingClientRect().bottom)) + 16)}px`);
  };
  const observer = new ResizeObserver(positionPanel);
  observer.observe(document.querySelector('#desk-app .masthead'));
  window.addEventListener('resize', positionPanel);
  const panel = panels.bindPanel({
    id: 'research', label: '我的研究', dialog, trigger, quad: focusQuad,
    onOpen() { positionPanel(); if (!frame.getAttribute('src')) frame.src = './my-research.html'; else syncTheme(); },
  });
  const unsubscribe = subscribe(syncTheme);
  const receive = event => {
    if (event.origin === location.origin && event.source === frame.contentWindow && event.data?.type === 'research-close') panel.close();
  };
  window.addEventListener('message', receive);
  trigger.addEventListener('click', panel.open);
  return { open: panel.open, destroy() { observer.disconnect(); window.removeEventListener('resize', positionPanel); unsubscribe(); window.removeEventListener('message', receive); trigger.removeEventListener('click', panel.open); panel.destroy(); dialog.remove(); } };
}
