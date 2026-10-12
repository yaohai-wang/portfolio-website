// Shared object → camera → panel navigation, inspired by EdwinjJ1/personal-website
// 002/site/js/app.js. The room remains the user's complete-scene artwork.
export function createDeskInteractions({ app, artboard, camera, tooltip }) {
  const entries = new Map();
  const cleanups = [];
  let active = null;
  let destroyed = false;
  const listen = (target, type, callback, options) => {
    target.addEventListener(type, callback, options);
    const remove = () => target.removeEventListener(type, callback, options);
    cleanups.push(remove);
    return remove;
  };
  const hideTip = () => { tooltip.hidden = true; };
  const focusOptions = () => ({
    anchor: innerWidth >= 900 ? { x: .27, y: .5 } : { x: .5, y: .55 },
    padding: 1.4, maxZoom: 3.2, duration: 800,
  });

  function bindObject(trigger, label) {
    trigger.classList.add('desk-object');
    trigger.dataset.objectLabel = label;
    const showTip = () => {
      if (artboard.classList.contains('is-panning')) return;
      const box = trigger.getBoundingClientRect();
      tooltip.textContent = label;
      tooltip.hidden = false;
      const half = tooltip.getBoundingClientRect().width / 2 + 12;
      tooltip.style.left = `${Math.min(innerWidth - half, Math.max(half, box.left + box.width / 2))}px`;
      tooltip.style.top = `${Math.max(80, box.top - 12)}px`;
    };
    const removers = [
      listen(trigger, 'pointerenter', event => { if (event.pointerType !== 'touch') showTip(); }),
      listen(trigger, 'pointerleave', hideTip),
      listen(trigger, 'pointerdown', hideTip),
      listen(trigger, 'focus', showTip),
      listen(trigger, 'blur', hideTip),
      listen(trigger, 'click', hideTip),
    ];
    return () => removers.forEach(remove => remove());
  }

  function setExpanded(entry, expanded) {
    entry.trigger.setAttribute('aria-expanded', String(expanded));
    entry.trigger.classList.toggle('is-selected', expanded);
    document.querySelectorAll(`[data-panel-shortcut="${entry.id}"]`).forEach(button => {
      button.setAttribute('aria-expanded', String(expanded));
      button.setAttribute('aria-controls', entry.dialog.id);
    });
  }

  function closeEntry(entry, { switching = false } = {}) {
    if (active !== entry) return;
    active = null;
    setExpanded(entry, false);
    entry.onClose?.();
    if (entry.dialog.open) entry.dialog.close();
    if (!switching) {
      delete app.dataset.panelOpen;
      hideTip();
      void camera.restore({ duration: 650 });
      const previous = entry.returnFocus;
      const target = previous?.isConnected && previous.getClientRects().length
        && !previous.closest('dialog:not([open])') ? previous : entry.trigger;
      target.focus({ preventScroll: true });
      hideTip();
    }
  }

  function bindPanel({ id, label, dialog, trigger, quad, onOpen, onClose }) {
    if (entries.has(id)) throw new Error(`Desk panel ${id} is already registered`);
    dialog.id ||= `desk-${id}-dialog`;
    dialog.classList.add('desk-panel');
    dialog.setAttribute('aria-modal', 'false');
    document.body.append(dialog);
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);
    const unbindObject = bindObject(trigger, label);
    dialog.querySelectorAll('.dc-close,.dn-close,.dw-close,.dp-close').forEach(button => {
      button.classList.add('desk-panel-close-legacy');
      button.tabIndex = -1;
    });
    const bar = document.createElement('div');
    bar.className = 'desk-panel-bar';
    const name = document.createElement('span');
    name.className = 'desk-panel-label'; name.textContent = label;
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'desk-panel-back'; back.textContent = '返回桌面';
    bar.append(name, back); dialog.prepend(bar);
    const entry = { id, dialog, trigger, quad, onOpen, onClose, returnFocus: null };
    entries.set(id, entry);
    setExpanded(entry, false);
    const close = () => closeEntry(entry);
    const open = () => {
      if (destroyed || active === entry) return;
      const initiatingElement = document.activeElement;
      if (active) closeEntry(active, { switching: true });
      entry.returnFocus = initiatingElement;
      active = entry;
      hideTip();
      dialog.dataset.style = app.dataset.style;
      app.dataset.panelOpen = id;
      setExpanded(entry, true);
      dialog.show();
      dialog.scrollTop = 0;
      void camera.focus(quad, focusOptions());
      onOpen?.();
      back.focus({ preventScroll: true });
    };
    const removeBack = listen(back, 'click', close);
    // Native close events arrive asynchronously. Ignore a previous close event
    // if the same panel was reopened before that event was delivered.
    const removeClose = listen(dialog, 'close', () => { if (!dialog.open) close(); });
    return { open, close, destroy() {
      close(); removeBack(); removeClose(); unbindObject(); bar.remove(); entries.delete(id);
    } };
  }

  listen(document, 'keydown', event => {
    if (!active || event.key !== 'Escape' || event.isComposing) return;
    // A photo viewer/help dialog is a deeper level: let its native Escape work.
    if (document.querySelector('dialog:modal')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    closeEntry(active);
  }, true);
  listen(artboard, 'click', event => {
    if (active && !event.target.closest('.desk-object,button,a')) closeEntry(active);
  });
  listen(window, 'resize', () => { if (active) void camera.focus(active.quad, { ...focusOptions(), duration: 0 }); });

  return {
    bindPanel, bindObject,
    close() { if (active) closeEntry(active); },
    destroy() { if (active) closeEntry(active); destroyed = true; cleanups.forEach(remove => remove()); entries.clear(); },
  };
}
