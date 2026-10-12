const DB_NAME = 'desk-photo-album';
const STORE = 'photos';
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const ALBUMS = [
  { id: 'cats', title: '小猫小猫！', count: 6, portrait: true },
  { id: 'food', title: '就吃就吃！', count: 6 },
  { id: 'travel', title: '到处看看', count: 17 },
].map(album => ({ ...album, photos: Array.from({ length: album.count }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return { id: `${album.id}-${number}`, album: album.id, name: `${album.title} · ${number}`,
    src: new URL(`./assets/photos/${album.id}/${number}.jpg`, import.meta.url).href };
}) }));
const SHARED_PHOTOS = ALBUMS.flatMap(album => album.photos);

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}
function makeButton(className, text, label) {
  const result = node('button', className, text); result.type = 'button';
  if (label) result.setAttribute('aria-label', label);
  return result;
}
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB is not available')); return; }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database is blocked'));
  });
}
function transaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const result = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Storage was interrupted'));
  });
}
async function readableImage(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try { image.src = url; await image.decode(); return image.naturalWidth > 0 && image.naturalHeight > 0; }
  catch { return false; }
  finally { URL.revokeObjectURL(url); }
}

/** Shared albums ship with the site; visitor-added files stay in IndexedDB. */
export function initDeskPhotos({ trigger, panels, focusQuad }) {
  if (!trigger) throw new Error('A camera trigger is required');
  if (!panels?.bindPanel) throw new Error('The shared desk panel controller is required');
  let photos = [], deleted = [], db = null, storageReady = false, memoryOnly = false, busy = false;
  let destroyed = false, undoTimer = null, viewerIndex = 0, lastViewerTrigger = null;
  let activeAlbum = null, viewerPhotos = [];
  const urls = new Map();
  const gallery = node('dialog', 'dp-dialog'); gallery.setAttribute('aria-labelledby', 'desk-photos-title');
  const header = node('header', 'dp-header');
  const titleGroup = node('div', '');
  titleGroup.append(node('p', 'dp-eyebrow', 'A PERSONAL PHOTO JOURNAL'));
  const heading = node('h2', '', '光影收藏'); heading.id = 'desk-photos-title';
  titleGroup.append(heading, node('p', 'dp-intro', '把值得记住的瞬间，留在这张桌上。'));
  const close = makeButton('dp-close', '×', '关闭相册'); header.append(titleGroup, close);
  const toolbar = node('div', 'dp-toolbar');
  const count = node('p', 'dp-count', '正在打开相册…');
  const add = makeButton('dp-add', '＋  添加照片'); toolbar.append(count, add);
  const message = node('p', 'dp-message'); message.setAttribute('role', 'status'); message.hidden = true;
  const folders = node('div', 'dp-folders'); folders.setAttribute('aria-label', '相册文件夹');
  const albumNav = node('nav', 'dp-album-nav'); albumNav.setAttribute('aria-label', '相册导航');
  const albumBack = makeButton('dp-album-back', '←  全部相册'); albumNav.append(albumBack);
  const grid = node('div', 'dp-grid dp-album-grid');
  const empty = node('div', 'dp-empty');
  const emptyIcon = node('span', 'dp-camera-symbol', '◎'); emptyIcon.setAttribute('aria-hidden', 'true');
  empty.append(emptyIcon, node('h3', '', '第一张照片，从这里开始'), node('p', '', '添加你拍下的风景、建筑，或日常片刻。'));
  const firstAdd = makeButton('dp-empty-add', '选择照片  ↗'); empty.append(firstAdd);
  const undoBar = node('div', 'dp-undo'); undoBar.hidden = true;
  const undoText = node('span', ''); const undo = makeButton('', '撤销移除'); undoBar.append(undoText, undo);
  const footer = node('footer', 'dp-footer');
  const privacy = node('p', '', '照片只保存在此浏览器，不会上传。清除浏览器数据会移除相册。');
  footer.append(privacy, node('p', 'dp-format', 'JPG · PNG · WEBP · GIF · AVIF  /  每张最多 20 MB'));
  const picker = node('input', ''); picker.type = 'file'; picker.accept = 'image/*'; picker.multiple = true; picker.hidden = true;
  gallery.append(header, toolbar, message, folders, albumNav, grid, empty, undoBar, footer, picker);

  const viewer = node('dialog', 'dp-viewer'); viewer.setAttribute('aria-label', '照片大图');
  const viewerClose = makeButton('dp-viewer-close', '×', '关闭大图');
  const prev = makeButton('dp-viewer-prev', '‹', '上一张照片');
  const next = makeButton('dp-viewer-next', '›', '下一张照片');
  const image = node('img', 'dp-viewer-image');
  const caption = node('div', 'dp-viewer-caption');
  const imageName = node('p', 'dp-viewer-name'); const imageIndex = node('p', 'dp-viewer-index');
  caption.append(imageName, imageIndex); viewer.append(viewerClose, prev, image, next, caption);
  document.body.append(gallery, viewer);

  const ready = (async () => {
    try {
      db = await openDatabase();
      const result = await transaction(db, 'readonly', store => store.getAll());
      if (destroyed) { db.close(); return; }
      photos = (Array.isArray(result) ? result : []).filter(photo => photo.blob instanceof Blob)
        .sort((a, b) => b.createdAt - a.createdAt);
      db.onversionchange = () => { db.close(); db = null; memoryOnly = true; render(); };
    } catch {
      db?.close(); db = null; memoryOnly = true;
    } finally { storageReady = true; if (!destroyed) render(); }
  })();

  function showMessage(text, error = false) {
    message.textContent = text; message.hidden = !text; message.classList.toggle('is-error', error);
  }
  function getURL(photo) {
    if (photo.src) return photo.src;
    if (!urls.has(photo.id)) urls.set(photo.id, URL.createObjectURL(photo.blob));
    return urls.get(photo.id);
  }
  function allPhotos() { return [...SHARED_PHOTOS, ...photos]; }
  function currentPhotos() {
    return activeAlbum === 'local' ? photos : ALBUMS.find(album => album.id === activeAlbum)?.photos || [];
  }
  function navigateAlbum(id) {
    const previous = activeAlbum;
    activeAlbum = id; showMessage(''); render(); gallery.scrollTop = 0;
    if (id) albumBack.focus({ preventScroll: true });
    else folders.querySelector(`[data-album-id="${previous}"]`)?.focus({ preventScroll: true });
  }
  function render() {
    const albums = [...ALBUMS, ...(photos.length || activeAlbum === 'local' ? [{ id: 'local', title: '本机照片', photos }] : [])];
    const selected = albums.find(album => album.id === activeAlbum);
    const items = currentPhotos();
    heading.textContent = selected?.title || '光影收藏';
    count.textContent = selected ? `${String(items.length).padStart(2, '0')} 张照片`
      : `${albums.length} 个相册 · ${allPhotos().length} 张照片`;
    add.disabled = busy || !storageReady; firstAdd.disabled = busy || !storageReady;
    add.textContent = busy ? '正在保存…' : '＋  添加照片';
    gallery.setAttribute('aria-busy', String(busy));
    folders.hidden = !!activeAlbum; albumNav.hidden = !activeAlbum; grid.hidden = !activeAlbum;
    grid.classList.toggle('dp-album--portrait', !!selected?.portrait);
    grid.setAttribute('aria-label', selected ? `${selected.title}的照片` : '照片');
    folders.replaceChildren();
    if (!activeAlbum) albums.forEach(album => {
      const folder = makeButton('dp-folder', '', `打开相册：${album.title}，${album.photos.length} 张照片`);
      folder.dataset.albumId = album.id;
      const cover = node('img', 'dp-folder-cover'); cover.src = getURL(album.photos[0]);
      cover.alt = ''; cover.loading = 'lazy'; cover.decoding = 'async';
      const label = node('span', 'dp-folder-label', album.title);
      const meta = node('span', 'dp-folder-meta', `${String(album.photos.length).padStart(2, '0')} 张照片  ↗`);
      folder.append(cover, label, meta); folder.addEventListener('click', () => navigateAlbum(album.id));
      folders.append(folder);
    });
    grid.replaceChildren();
    const existing = new Set(photos.map(photo => photo.id));
    for (const [id, url] of urls) { if (!existing.has(id)) { URL.revokeObjectURL(url); urls.delete(id); } }
    items.forEach((photo, index) => {
      const card = node('article', 'dp-photo');
      const open = makeButton('dp-photo-open', '', `查看照片：${photo.name}`);
      const thumbnail = node('img', ''); thumbnail.src = getURL(photo); thumbnail.alt = photo.name;
      thumbnail.loading = 'lazy'; thumbnail.decoding = 'async'; open.append(thumbnail);
      open.addEventListener('click', () => { lastViewerTrigger = open; openViewer(index); });
      const details = node('div', 'dp-photo-details');
      const name = node('p', 'dp-photo-name', photo.name); name.title = photo.name;
      details.append(name);
      if (!photo.src) {
        const remove = makeButton('dp-photo-remove', '−', `移除 ${photo.name}`); remove.disabled = busy;
        remove.addEventListener('click', () => removePhoto(photo));
        details.append(remove);
      }
      card.append(open, details); grid.append(card);
    });
    empty.hidden = activeAlbum !== 'local' || photos.length > 0 || !storageReady;
    privacy.textContent = memoryOnly
      ? '站内分组随网站展示。浏览器未允许持久保存，你自行添加的照片刷新后会丢失。'
      : '站内分组随网站展示。你自行添加的照片只保存在此浏览器，不会上传；清除浏览器数据会移除本机照片。';
    privacy.classList.toggle('dp-storage-warning', memoryOnly);
    undoBar.hidden = deleted.length === 0;
    undoText.textContent = `已移除 ${deleted.length} 张照片`;
  }
  async function addFiles(files) {
    await ready;
    if (busy || destroyed || !files.length) return;
    busy = true; showMessage('正在保存照片…'); render();
    let added = 0, duplicates = 0;
    const errors = [];
    const fingerprints = new Set(photos.map(photo => photo.fingerprint));
    for (const file of files) {
      if (destroyed) break;
      const fingerprint = `${file.name}\u0000${file.type}\u0000${file.size}\u0000${file.lastModified}`;
      if (fingerprints.has(fingerprint)) { duplicates++; continue; }
      if (!TYPES.has(file.type)) { errors.push(`${file.name}：格式暂不支持`); continue; }
      if (file.size > MAX_FILE_SIZE) { errors.push(`${file.name}：超过 20 MB`); continue; }
      if (!(await readableImage(file))) { errors.push(`${file.name}：无法读取图像`); continue; }
      const photo = { id: crypto.randomUUID(), name: file.name, type: file.type, blob: file,
        size: file.size, createdAt: Date.now(), fingerprint };
      try {
        if (db) await transaction(db, 'readwrite', store => store.put(photo));
        if (destroyed) break;
        photos.unshift(photo); fingerprints.add(fingerprint); added++;
      } catch (error) {
        errors.push(error?.name === 'QuotaExceededError' ? '浏览器存储空间已满，请移除部分照片后重试' : `${file.name}：保存失败，请重试`);
        if (error?.name === 'QuotaExceededError') break;
      }
    }
    busy = false;
    if (destroyed) return;
    const report = [];
    if (added) report.push(`已添加 ${added} 张照片。`);
    if (duplicates) report.push(`跳过 ${duplicates} 张重复照片。`);
    if (errors.length) report.push(errors.slice(0, 2).join('；') + (errors.length > 2 ? `；另有 ${errors.length - 2} 个文件未添加。` : '。'));
    if (added) activeAlbum = 'local';
    showMessage(report.join(' '), errors.length > 0); render();
  }
  async function removePhoto(photo) {
    if (busy) return;
    busy = true; render();
    let removed = false;
    try {
      if (db) await transaction(db, 'readwrite', store => store.delete(photo.id));
      photos = photos.filter(item => item.id !== photo.id); deleted.push(photo);
      clearTimeout(undoTimer);
      undoTimer = setTimeout(() => { deleted = []; render(); }, 45000);
      showMessage('照片已移除，可以撤销。'); removed = true;
    } catch { showMessage('暂时无法移除这张照片，请重试。', true); }
    finally { busy = false; render(); if (removed && gallery.open && !viewer.open && !destroyed) undo.focus({ preventScroll: true }); }
  }
  async function restore() {
    if (!deleted.length || busy) return;
    const restoring = [...deleted]; busy = true; render();
    try {
      if (db) await transaction(db, 'readwrite', store => { restoring.forEach(photo => store.put(photo)); });
      const existing = new Set(photos.map(photo => photo.id));
      photos.push(...restoring.filter(photo => !existing.has(photo.id)));
      photos.sort((a, b) => b.createdAt - a.createdAt);
      activeAlbum = 'local';
      deleted = []; clearTimeout(undoTimer); showMessage(`已恢复 ${restoring.length} 张照片。`);
    } catch { showMessage('恢复失败，请稍后重试。', true); }
    finally { busy = false; render(); if (gallery.open && !viewer.open && !destroyed) add.focus({ preventScroll: true }); }
  }
  function updateViewer() {
    const items = viewerPhotos;
    const photo = items[viewerIndex]; if (!photo) { viewer.close(); return; }
    image.src = getURL(photo); image.alt = photo.name;
    imageName.textContent = photo.name; imageIndex.textContent = `${viewerIndex + 1} / ${items.length}`;
    prev.disabled = items.length < 2; next.disabled = items.length < 2;
  }
  function openViewer(index) {
    if (destroyed || !gallery.open || !currentPhotos()[index]) return;
    viewerPhotos = [...currentPhotos()];
    viewerIndex = index; updateViewer();
    if (!viewer.open) viewer.showModal(); viewerClose.focus();
  }
  function shift(direction) { const length = viewerPhotos.length; if (length) { viewerIndex = (viewerIndex + direction + length) % length; updateViewer(); } }
  const panel = panels.bindPanel({
    id: 'photos', label: '相册', dialog: gallery, trigger, quad: focusQuad,
    onOpen() { activeAlbum = null; render(); },
    onClose() {
      // Closing the parent must not let the queued child close event steal focus
      // from the next sibling panel. The controller restores the parent focus.
      lastViewerTrigger = null;
      if (viewer.open) viewer.close();
      image.removeAttribute('src');
      gallery.classList.remove('dp-dragging');
    },
  });
  const select = () => { if (!busy) picker.click(); };
  trigger.addEventListener('click', panel.open);
  close.addEventListener('click', panel.close);
  albumBack.addEventListener('click', () => navigateAlbum(null));
  add.addEventListener('click', select); firstAdd.addEventListener('click', select);
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; addFiles(files); });
  undo.addEventListener('click', restore);
  viewerClose.addEventListener('click', () => viewer.close());
  prev.addEventListener('click', () => shift(-1)); next.addEventListener('click', () => shift(1));
  viewer.addEventListener('close', () => {
    if (viewer.open) return;
    image.removeAttribute('src');
    if (gallery.open && !destroyed && lastViewerTrigger?.isConnected) lastViewerTrigger.focus({ preventScroll: true });
  });
  viewer.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'ArrowLeft') { event.preventDefault(); shift(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); shift(1); }
  });
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const b = viewer.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) viewer.close();
  });
  gallery.addEventListener('dragover', event => { event.preventDefault(); if (!busy) gallery.classList.add('dp-dragging'); });
  gallery.addEventListener('dragleave', event => { if (!gallery.contains(event.relatedTarget)) gallery.classList.remove('dp-dragging'); });
  gallery.addEventListener('drop', event => {
    event.preventDefault(); gallery.classList.remove('dp-dragging');
    addFiles([...event.dataTransfer.files]);
  });
  render();
  return {
    open: panel.open, close: panel.close,
    destroy() {
      panel.close(); destroyed = true; panel.destroy?.(); clearTimeout(undoTimer);
      trigger.removeEventListener('click', panel.open); gallery.remove(); viewer.remove(); db?.close();
      for (const url of urls.values()) URL.revokeObjectURL(url); urls.clear();
    },
  };
}
