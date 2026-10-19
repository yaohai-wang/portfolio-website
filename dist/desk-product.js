// Shared product-sheet shell. Camera, focus, hover and close behavior are owned
// exclusively by createDeskInteractions, just like every other desk module.
export function mountDeskProduct({ id, label, markup, trigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  dialog.className = `desk-product-dialog ${id}-dialog`;
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  // Markup is authored locally by the product modules, never external content.
  dialog.innerHTML = markup;
  const panel = panels.bindPanel({
    id, label, dialog, trigger, quad: focusQuad,
    onOpen: () => { dialog.querySelector('.desk-product-body').scrollTop = 0; },
  });
  trigger.addEventListener('click', panel.open);
  return { open: panel.open, close: panel.close, destroy() {
    trigger.removeEventListener('click', panel.open);
    panel.destroy(); dialog.remove();
  } };
}
