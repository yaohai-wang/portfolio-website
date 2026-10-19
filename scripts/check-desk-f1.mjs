// Local UI verification; set PLAYWRIGHT_MODULE / CHROMIUM_EXECUTABLE for an existing runtime.
// The read-only preview is work/qa/f1-web-size-120/preview.mjs. Default: full final checks.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'work/qa/f1-web-size-120');
const phase=process.argv[2]||'after';
const visualOnly=process.env.DESK_VISUAL_ONLY==='1';
const base=process.env.DESK_PREVIEW_URL||'http://127.0.0.1:4199';
const themes=['comic','cyberpunk','pixel','blueprint','retro'];
const fixtures=Object.fromEntries(await Promise.all(['news','weather'].map(async id=>['/api/desk-'+id,await readFile(path.join(root,'dist/data/desk-'+id+'.json'),'utf8')])));
const report={phase,checks:[],errors:[],screenshots:[],fixtures:'News/weather local snapshots, chat status and remote music cover fixtures. External service availability is not tested.'};
await mkdir(path.join(out,phase),{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
let page;
const settle=()=>page.waitForTimeout(850);
const ready=()=>page.waitForFunction(()=>{const n=document.querySelector('#current-layer');return n&&!n.hidden&&n.dataset.sceneStatus==='ready'&&n.dataset.sceneTheme===document.documentElement.dataset.uiTheme;});
const check=(name)=>{report.checks.push(name);console.log('PASS',name);};
const shot=async(name,locator)=>{await (locator||page).screenshot({path:path.join(out,phase,name+'.png')});report.screenshots.push(name+'.png');};
async function setup(options={}){
 const context=await browser.newContext({viewport:{width:1600,height:1000},reducedMotion:'reduce',serviceWorkers:'block',...options});
 await context.addInitScript(()=>localStorage.setItem('selectedUniverse','comic'));
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(fixtures[u.pathname])return route.fulfill({contentType:'application/json',body:fixtures[u.pathname]});
  if(u.pathname==='/api/desk-chat/status')return route.fulfill({contentType:'application/json',body:'{"configured":false}'});
  if(u.hostname==='f1.youkai-ou.com')return route.fulfill({contentType:'text/html',body:'<title>F1 destination fixture</title>'});
  if(u.hostname.endsWith('.music.126.net')&&route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>'});
  return route.continue();
 });
 page=await context.newPage();page.setDefaultTimeout(30000);
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text()+' '+m.location().url);});
 page.on('requestfailed',r=>report.errors.push('REQUEST '+r.url()+' '+r.failure()?.errorText));
 page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+': '+r.url());});
 await page.goto(base+'/desk-universes.html',{waitUntil:'load'});
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(n=>n.sheet)),true,'Every stylesheet loaded');
 await ready();await settle();return context;
}
async function select(theme){await page.locator('#style-nav [data-theme-id="'+theme+'"]').click();await ready();await settle();}
async function clickObject(selector,touch=false,hoverOnly=false){
 const trigger=page.locator(selector);
 const exposed=()=>trigger.evaluate(n=>{const b=n.getBoundingClientRect();for(const y of [.5,.25,.75,.1,.9])for(const x of [.5,.25,.75,.1,.9]){const px=b.x+b.width*x,py=b.y+b.height*y;const top=document.elementFromPoint(px,py);if(top===n||n.contains(top))return{x:px,y:py};}return null;});
 let point=await exposed();
 // The existing mobile camera crops the wide desk. Use its ordinary touch-pan
 // gesture to reach offscreen props; do not reposition models or change camera UX.
 for(let attempt=0;touch&&!point&&attempt<6;attempt++){
  const b=await trigger.boundingBox(),v=page.viewportSize();
  const dx=Math.max(-v.width*.65,Math.min(v.width*.65,v.width*.5-(b.x+b.width/2)));
  const dy=Math.max(-v.height*.25,Math.min(v.height*.25,v.height*.65-(b.y+b.height/2)));
  const start={x:dx>0?v.width*.18:v.width*.82,y:v.height*.5};
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,radiusX:5,radiusY:5}]});
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+dx*i/8,y:start.y+dy*i/8,radiusX:5,radiusY:5}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();await settle();point=await exposed();
 }
 assert.ok(point,'Exposed physical click target: '+selector);
 if(hoverOnly){await page.mouse.move(point.x,point.y);return trigger;}
 if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
 await settle();return trigger;
}
async function close(trigger,escape=false){
 if(escape)await page.keyboard.press('Escape');else await page.locator('.desk-panel[open] .desk-panel-back').click();
 await settle();assert.equal(await page.locator('.desk-panel[open]').count(),0);
 assert.equal(await trigger.evaluate(n=>document.activeElement===n),true,'Return focus');
}
try{
 const context=await setup();
 for(const theme of themes){
  await select(theme);
  await shot(theme+'-scene');await shot(theme+'-selector',page.locator('.controls'));
  for(const [id,selector] of (visualOnly?[]:[['dream-home','#dream-home-toy'],['food','#food-ramen']])){
   const trigger=await clickObject(selector);const dialog=page.locator('#desk-'+id+'-dialog');
   await dialog.waitFor({state:'visible'});await page.mouse.move(0,200);await shot(theme+'-'+id,dialog);
   await writeFile(path.join(out,phase,theme+'-'+id+'.html'),await dialog.innerHTML());
   assert.equal(await page.locator('.desk-panel[open]').count(),1);await close(trigger);check(theme+' existing '+id);
  }
  if(phase!=='before'){
   const initial=await page.locator('#scene-frame').getAttribute('style');
   const monitor=await clickObject('.dc-screen-trigger');
   const monitorCamera=await page.locator('#scene-frame').getAttribute('style');
   const instance=await page.locator('#desk-chat-dialog').elementHandle();await close(monitor);
   for(const [id,selector,label] of [['f1','#f1-car','围场助手 · F1 产品'],['chat','#chat-keyboard','键盘 · 与 Kai 聊聊'],['chat','#chat-mouse','鼠标 · 与 Kai 聊聊'],['coffee','#coffee-cup','咖啡与茶'],['games','#games-switch','我在玩的游戏']]){
    const trigger=await clickObject(selector,false,true);
    assert.equal(await page.locator('#object-tip').innerText(),label);
    assert.equal(await trigger.evaluate(n=>getComputedStyle(n).cursor),'pointer');
    await clickObject(selector);
    const dialog=page.locator('#desk-'+id+'-dialog');await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('.desk-panel[open]').count(),1);
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    if(id==='chat'){
     assert.equal(await page.locator('#scene-frame').getAttribute('style'),monitorCamera);
     assert.equal(await instance.evaluate(n=>n===document.querySelector('#desk-chat-dialog')),true);
     assert.equal(await page.locator('.dc-dialog').count(),1);
    }
    if(id==='f1'){
     await dialog.locator('img').evaluate(n=>n.decode());
     assert.ok((await dialog.locator('img').getAttribute('src')).endsWith('/f1-project/paddock-home.jpg'));
     assert.equal(await dialog.locator('a').getAttribute('href'),'https://f1.youkai-ou.com');
    }
    if(id==='coffee')assert.deepEqual(await dialog.locator('.food-words > span').allTextContents(),['最喜欢拿铁 ☕','也很喜欢乌龙茶 🍵']);
    if(id==='games'){
     const text=await dialog.innerText();
     for(const s of ['我在玩的游戏','Splatoon','League of Legends','不太甘心输。'])assert.ok(text.includes(s));
    }
    await page.mouse.move(800,20);await shot(theme+'-'+selector.slice(1));
    await close(trigger,id==='games');
    assert.equal(await page.locator('#scene-frame').getAttribute('style'),initial);
    check(theme+' '+selector+': hover, physical click, single panel, camera and return focus');
   }
   for(const [id,selector] of (visualOnly?[]:[['photos','#camera-gallery'],['music','#music-headphones'],['about','#about-board'],['research','#research-magazine'],['food','#food-drink'],['news','.dn-screen-art'],['weather','.dw-clock']])){
    const trigger=await clickObject(selector);assert.equal(await page.locator('#desk-app').getAttribute('data-panel-open'),id);
    assert.equal(await page.locator('.desk-panel[open]').count(),1);await close(trigger);check(theme+' existing '+id+' physical entrance');
   }
  }
 }
 if(phase!=='before'&&!visualOnly){
  await page.locator('#f1-car').focus();await page.keyboard.press('Enter');await settle();
  assert.equal(await page.locator('#desk-f1-dialog').isVisible(),true);
  await select('cyberpunk');assert.equal(await page.locator('.desk-panel[open]').count(),1);
  const popupPromise=context.waitForEvent('page');await page.locator('#desk-f1-dialog .dh-play').click();
  const popup=await popupPromise;await popup.waitForLoadState();assert.equal(popup.url(),'https://f1.youkai-ou.com/');
  assert.equal(await popup.evaluate(()=>window.opener===null),true);await popup.close();
  await page.locator('#open-chat').click();await settle();assert.equal(await page.locator('#desk-f1-dialog').isVisible(),false);
  assert.equal(await page.locator('.desk-panel[open]').count(),1);await close(page.locator('#open-chat'),true);
  check('Keyboard activation, open-panel theme switch, new-tab CTA, mutual exclusion and Escape');
  const b=await page.locator('#f1-car').boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+70,b.y+b.height/2-40,{steps:8});await page.mouse.up();
  assert.equal(await page.locator('.desk-panel[open]').count(),0);await page.locator('#reset-view').click();await settle();check('Dragging from new hotspot does not open a panel');
 }
 await context.close();
 if(phase!=='before'&&!visualOnly)for(const width of [390,320]){
  const mobile=await setup({viewport:{width,height:844},isMobile:true,hasTouch:true});
  for(const theme of themes){
   await select(theme);
   for(const [id,selector] of [['f1','#f1-car'],['chat','#chat-keyboard'],['chat','#chat-mouse'],['coffee','#coffee-cup'],['games','#games-switch']]){
    const trigger=await clickObject(selector,true);const dialog=page.locator('#desk-'+id+'-dialog');await dialog.waitFor({state:'visible'});
    const fits=await dialog.evaluate(n=>{const r=n.getBoundingClientRect(),dock=document.querySelector('.controls').getBoundingClientRect();return {noOverflow:n.scrollWidth<=n.clientWidth+1,inViewport:r.left>=0&&r.right<=innerWidth+1&&r.top>=0,aboveDock:r.bottom<=dock.top+1};});
    assert.ok(Object.values(fits).every(Boolean),JSON.stringify({width,id,...fits}));
    assert.equal(await page.locator('.desk-panel[open]').count(),1);
    if(width===390)await shot('mobile-'+theme+'-'+selector.slice(1));
    await close(trigger);check(width+'px '+theme+' '+selector+' touch and return');
   }
  }
  await mobile.close();
 }
 assert.deepEqual(report.errors,[]);
 report.passed=true;
}catch(e){report.failure=e.stack;console.error(e);process.exitCode=1;try{await shot('failure');}catch{}}
finally{await browser.close();await writeFile(path.join(out,phase,visualOnly?'visual-refresh.json':'report.json'),JSON.stringify(report,null,2)+'\n');}
