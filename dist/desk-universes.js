import { createDeskCamera } from './desk-camera.js';
import { initDeskWeather } from './desk-weather.js';
import { initDeskNews } from './desk-news.js';
import { initDeskPhotos } from './desk-photos.js';
import { positionDeskScreen } from './desk-screen.js';
import { createDeskBoom } from './desk-boom.js';
import { deskLayout } from './desk-layout.js';
import { initDeskChat } from './desk-chat.js';
import { createDeskInteractions } from './desk-interactions.js';
import { CHAT_API_BASE } from './desk-chat-config.js';

export const universes = [
  { id:'watercolor', file:'unified-scene/watercolor.png', name:'印象派水彩', short:'水彩', medium:'WATERCOLOR', line:'流动的光，温柔的颜色', color:'#edb5d7' },
  { id:'comic', file:'unified-scene/comic.png', name:'美式漫画', short:'美漫', medium:'COMIC BOOK', line:'把日常，画成故事的下一格', color:'#ef626c' },
  { id:'punk', file:'unified-scene/punk.png', name:'朋克拼贴', short:'朋克', medium:'PUNK COLLAGE', line:'撕开规则，拼出自己的秩序', color:'#ee6ce3' },
  { id:'mandala', file:'unified-scene/mandala.png', name:'曼陀罗', short:'曼陀罗', medium:'MANDALA', line:'在繁复的线条里，找到宁静', color:'#e6c85a' },
  { id:'pop', file:'unified-scene/pop.png', name:'波普艺术', short:'波普', medium:'POP ART', line:'让每一个平凡的瞬间，大声一点', color:'#efeb59' },
  { id:'future', file:'unified-scene/future.png', name:'新未来主义', short:'未来', medium:'NEO FUTURE', line:'此刻，接入另一个明天', color:'#62e8ee' },
  { id:'renaissance', file:'unified-scene/renaissance.png', name:'文艺复兴手稿', short:'手稿', medium:'RENAISSANCE', line:'每一笔，都是一次新的发现', color:'#dab98d' },
  { id:'ink', file:'unified-scene/ink.png', name:'黑白装饰画', short:'黑白', medium:'BLACK & WHITE', line:'褪去颜色，留下线条的呼吸', color:'#deded7' },
  { id:'graffiti', file:'unified-scene/graffiti.png', name:'街头涂鸦', short:'涂鸦', medium:'GRAFFITI', line:'把城市的自由，带回桌面', color:'#88dfa0' },
  { id:'offset', file:'unified-scene/offset.png', name:'胶版印刷', short:'胶印', medium:'OFFSET PRINT', line:'恰好的错位，意外的美感', color:'#efa177' },
];

const base = './assets/desk-universes/';
const app = document.querySelector('#desk-app');
let scene = document.querySelector('#scene-image');
let currentLayer = document.querySelector('#current-layer');
const head = document.querySelector('#spider-switch');
const nav = document.querySelector('#style-nav');
const help = document.querySelector('#help-panel');
const objectTip = document.querySelector('#object-tip');
const status = document.querySelector('#load-status');
const boom = createDeskBoom({app,trigger:head,soundButton:document.querySelector('#boom-sound')});
const cache = new Map();
let current = 0;
let request = 0;
let desired = 0;
let preloadStarted = false;
const number = index => String(index + 1).padStart(2, '0');
const path = index => base + universes[index].file;
// The approved exterior artwork is immutable. Only its visibility through the
// shared camera's window opening is masked; never regenerate it with the room.
const windowPath = index => `${base}kai-backgrounds/${number(index)}-${universes[index].id}.png`;

function configureLayer(layer, index) {
  // One complete Blender render includes every physical object and its shadow.
  layer.dataset.style = universes[index].id;
  layer.querySelector('.approved-window-view').src = windowPath(index);
}

function loadAsset(src) {
  if (cache.has(src)) return cache.get(src);
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    const fail = error => { cache.delete(src); reject(error); };
    img.onload = () => img.decode().then(() => resolve(img), fail);
    img.onerror = () => fail(new Error('Image unavailable'));
    img.src = src;
  });
  cache.set(src, promise);
  return promise;
}

function load(index) {
  const u = universes[index];
  const assets = [loadAsset(path(index)), loadAsset(windowPath(index)),
    loadAsset(`${base}approved-window-alpha-v2.png`)];
  // CSS screen/dialog textures must be ready alongside the physical objects.
  assets.push(loadAsset(`./assets/desk-materials/${u.id}.svg`));
  return Promise.all(assets);
}

async function decodeLayer(layer) {
  const images = [...layer.querySelectorAll('img')].filter(img => !img.hidden);
  await Promise.all(images.map(img => img.decode()));
}

const camera = createDeskCamera({
  viewport:document.querySelector('#artboard'),
  frame:document.querySelector('#scene-frame'),
  sourceWidth:deskLayout.sourceWidth,
  sourceHeight:deskLayout.sourceHeight,
  onChange:() => { objectTip.hidden = true; boom.clear(); },
});
const panels = createDeskInteractions({ app, artboard: document.querySelector('#artboard'), camera, tooltip: objectTip });
panels.bindObject(head, '蜘蛛侠 · 切换画风');

function updateInterface(index, replaceHash = true) {
  const u = universes[index];
  app.dataset.style = u.id;
  boom.setStyle(u.id);
  document.querySelectorAll('.dn-dialog,.dw-dialog,.dp-dialog,.dc-dialog').forEach(dialog=>{dialog.dataset.style=u.id;});
  // One model, one physical placement and one hit target across all ten styles.
  const box = deskLayout.spiderBounds;
  const hotspot = [box.left+box.width/2,box.top+box.height/2,box.width,box.height];
  ['x','y','width','height'].forEach((key,i) => head.style.setProperty(`--prop-${key}`,`${hotspot[i]}%`));
  document.documentElement.style.setProperty('--accent', u.color);
  document.querySelector('#style-count').innerHTML = `${number(index)} <i>/ 10</i>`;
  document.querySelector('#style-title').textContent = u.name;
  document.querySelector('#style-subtitle').textContent = `${u.medium} · ${u.line}`;
  head.setAttribute('aria-label', `点击显示器上的蜘蛛侠摆件，切换到${universes[(index + 1) % universes.length].name}画风`);
  for (const button of document.querySelectorAll('[data-universe]')) button.setAttribute('aria-pressed', String(Number(button.dataset.universe) === index));
  scene.alt = `${u.name}画风的耀海桌面，主显示器可打开对话，顶部蜘蛛侠摆件可切换画风；点击右侧竖屏阅读新闻，点击小闹钟查看东京时间与天气，桌面平放着《新建築》杂志，点击左侧尼康相机打开相册。`;
  document.title = `${u.name} · 桌面平行宇宙 · Kai`;
  if (replaceHash) history.replaceState(null, '', `#${u.id}`);
}

function screenProjection(quad, width, height) {
  return {source:quad.map(([x,y])=>[x*deskLayout.sourceWidth/100,y*deskLayout.sourceHeight/100]),
    sourceWidth:deskLayout.sourceWidth,sourceHeight:deskLayout.sourceHeight,width,height};
}
const weatherMount=document.querySelector('#desk-weather-mount');
const dataApiBase = ['localhost','127.0.0.1','::1'].includes(location.hostname) ? '' : CHAT_API_BASE;
positionDeskScreen(document.querySelector('#scene-frame'),weatherMount,screenProjection(deskLayout.clockQuad,360,158));
const weatherClock=initDeskWeather({mount:weatherMount,panels,focusQuad:deskLayout.clockQuad,apiBase:dataApiBase});
document.querySelector('#open-weather').addEventListener('click',weatherClock.open);
const newsMount=document.querySelector('#desk-news-mount');
positionDeskScreen(document.querySelector('#scene-frame'),newsMount,screenProjection(deskLayout.newsQuad,300,540));
const newsReader=initDeskNews({mount:newsMount,panels,focusQuad:deskLayout.newsQuad,apiBase:dataApiBase});
const chatMount=document.querySelector('#desk-chat-mount');
positionDeskScreen(document.querySelector('#scene-frame'),chatMount,screenProjection(deskLayout.monitorQuad,756,419));
const chat=initDeskChat({
  mount:chatMount,panels,focusQuad:deskLayout.monitorQuad,
});
document.querySelector('#open-chat').addEventListener('click',()=>chat.open());
const photoTrigger=document.querySelector('#camera-gallery');
for (const key of ['left','top','width','height']) photoTrigger.style[key]=`${deskLayout.cameraBounds[key]}%`;
const photoBox=deskLayout.cameraBounds;
const photoQuad=[[photoBox.left,photoBox.top],[photoBox.right,photoBox.top],[photoBox.right,photoBox.bottom],[photoBox.left,photoBox.bottom]];
const photoAlbum=initDeskPhotos({trigger:photoTrigger,panels,focusQuad:photoQuad});
document.querySelector('#open-news').addEventListener('click',newsReader.open);
document.querySelector('#open-photos').addEventListener('click',photoAlbum.open);

async function select(index, {hash = true} = {}) {
  index = (index + universes.length) % universes.length;
  desired = index;
  const serial = ++request;
  const statusDelay = setTimeout(() => {
    if (serial !== request) return;
    status.textContent = `正在进入${universes[index].name}宇宙…`;
    status.hidden = false;
  }, 220);
  try {
    await load(index);
    if (serial !== request) return;
    // Each request owns a detached buffer, so rapid clicks cannot overwrite
    // another request's images while they are decoding.
    const preparedLayer = currentLayer.cloneNode(true);
    preparedLayer.querySelector('.scene-image').src = path(index);
    configureLayer(preparedLayer,index);
    await decodeLayer(preparedLayer);
    if (serial !== request) return;
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (serial !== request) return;
    // Commit all art, live displays, dialogs and navigation before one paint.
    // Keep the live modules mounted: changing style must not refetch their data.
    currentLayer.replaceWith(preparedLayer);
    currentLayer = preparedLayer;
    scene = currentLayer.querySelector('.scene-image');
    current = index;
    updateInterface(index, hash);
    clearTimeout(statusDelay);
    status.hidden = true;
    // Warm the next universe first; then the remaining images one at a time.
    load((index + 1) % universes.length).catch(() => {});
    if (!preloadStarted) {
      preloadStarted = true;
      void (async () => { for (let i=0;i<universes.length;i++) await load(i).catch(() => {}); })();
    }
  } catch (error) {
    if (serial !== request) return;
    desired = current;
    status.textContent = '这张画面暂时未能加载，请再次点击画风重试。';
    status.hidden = false;
  } finally { clearTimeout(statusDelay); }
}

universes.forEach((u,index) => {
  const tab = document.createElement('button');
  tab.className = 'style-tab';
  tab.type = 'button';
  tab.dataset.universe = index;
  tab.dataset.name = u.name;
  tab.style.setProperty('--swatch',u.color);
  tab.setAttribute('aria-label', `切换到${u.name}画风`);
  tab.setAttribute('aria-pressed',String(index === current));
  tab.innerHTML = '<span class="tab-swatch" aria-hidden="true"></span>';
  tab.addEventListener('click',() => select(index));
  tab.addEventListener('pointerenter',() => { void load(index).catch(() => {}); });
  tab.addEventListener('focus',() => { void load(index).catch(() => {}); });
  nav.append(tab);

});

head.addEventListener('click', () => {
  objectTip.hidden = true;
  boom.play();
  void select(desired + 1);
});
document.querySelector('#reset-view').addEventListener('click',() => { panels.close(); camera.reset(); });
document.querySelector('#help-toggle').addEventListener('click', () => help.showModal());
document.querySelector('#close-help').addEventListener('click', () => help.close());
help.addEventListener('click', event => {
  if (event.target !== help) return;
  const box = help.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) help.close();
});
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || event.target.closest('[data-scene-interactive]') || event.altKey || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    void select(desired + (event.key === 'ArrowRight' ? 1 : -1));
  } else if (/^[0-9]$/.test(event.key)) {
    event.preventDefault();
    void select(event.key === '0' ? 9 : Number(event.key)-1);
  } else if (event.code === 'Space' && !event.target.closest('button,a')) {
    event.preventDefault();
    void select(desired+1);
  } else if (event.key.toLowerCase() === 'r' || event.key === 'Escape') {
    camera.reset();
  }
});
window.addEventListener('hashchange',() => {
  const index = universes.findIndex(u => `#${u.id}` === location.hash);
  if (index !== -1 && index !== desired) void select(index,{hash:false});
});
const initial = universes.findIndex(u => `#${u.id}` === location.hash);
void select(initial === -1 ? 0 : initial);
