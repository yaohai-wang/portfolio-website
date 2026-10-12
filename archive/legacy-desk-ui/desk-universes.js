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
import { themeRegistry, subscribe, cycle, setTheme } from './ui/theme-provider.js';
import { mountThemeSwitcher, installModalSwitchers } from './ui/theme-switcher.js';
import { initThemeTransition } from './ui/theme-transition.js';

// Fixed, camera-matched scene exported from the approved latest model. UI theme
// changes never load art, replace scene nodes or call the desk camera.
const app = document.querySelector('#desk-app');
const head = document.querySelector('#spider-switch');
const nav = document.querySelector('#style-nav');
const help = document.querySelector('#help-panel');
const objectTip = document.querySelector('#object-tip');
const status = document.querySelector('#load-status');
const boom = createDeskBoom({app,trigger:head,soundButton:document.querySelector('#boom-sound')});
const box = deskLayout.spiderBounds;
const hotspot = [box.left+box.width/2,box.top+box.height/2,box.width,box.height];
['x','y','width','height'].forEach((key,i) => head.style.setProperty(`--prop-${key}`,`${hotspot[i]}%`));
const sceneImages = [...document.querySelectorAll('#current-layer img')];
Promise.all(sceneImages.map(img => img.decode())).catch(() => {
  status.textContent = '桌面图片未能加载，请刷新重试。'; status.hidden = false;
});

const camera = createDeskCamera({
  viewport:document.querySelector('#artboard'),
  frame:document.querySelector('#scene-frame'),
  sourceWidth:deskLayout.sourceWidth,
  sourceHeight:deskLayout.sourceHeight,
  onChange:() => { objectTip.hidden = true; boom.clear(); },
});
const panels = createDeskInteractions({ app, artboard: document.querySelector('#artboard'), camera, tooltip: objectTip });
panels.bindObject(head, '蜘蛛侠 · 切换 UI 主题');
mountThemeSwitcher(nav);
installModalSwitchers();
initThemeTransition();
subscribe(theme => {
  const index = themeRegistry.ids.indexOf(theme.themeId);
  document.querySelector('#style-count').textContent = theme.universeId;
  document.querySelector('#style-title').textContent = theme.displayName;
  document.querySelector('#style-subtitle').textContent = theme.themeName;
  head.setAttribute('aria-label', `点击蜘蛛侠，切换到 ${themeRegistry.themes[(index + 1) % 5].displayName}`);
  boom.setStyle(theme.themeId);
}, {immediate:true});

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

head.addEventListener('click', () => {
  objectTip.hidden = true;
  cycle();
  boom.play();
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
  if (/^[1-5]$/.test(event.key)) {
    event.preventDefault();
    setTheme(themeRegistry.ids[Number(event.key)-1]);
  } else if (event.code === 'Space' && !event.target.closest('button,a')) {
    event.preventDefault();
    cycle();
  } else if (event.key.toLowerCase() === 'r' || event.key === 'Escape') {
    camera.reset();
  }
});
// Legacy artwork hashes remain harmless bookmarks; UI persistence is owned by
// selectedUniverse and deliberately does not rewrite business/navigation URLs.
