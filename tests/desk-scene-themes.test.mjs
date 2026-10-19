import test from 'node:test';
import assert from 'node:assert/strict';
import {deskSceneThemes, deskWindowMask, decodeSceneImage, waitForSceneDecode, createSceneThemeController, mountDeskSceneThemes} from '../dist/desk-scene-themes.js';

const ids = ['comic','cyberpunk','pixel','blueprint','retro'];
const defer = () => { let resolve, reject; const promise = new Promise((yes,no) => {resolve=yes;reject=no;}); return {promise,resolve,reject}; };
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(t, options = {}) {
  const requests = [], states = [], shown = [], scheduled = new Map(), cancelled = [];
  let handle = 0;
  const controller = createSceneThemeController({
    loadImage: src => { const request={src,...defer()};requests.push(request);return request.promise; },
    present: pair => shown.push(pair.themeId),
    onState: state => states.push(state),
    scheduleIdle: callback => {scheduled.set(++handle,callback);return handle;},
    cancelIdle: id => {scheduled.delete(id);cancelled.push(id);},
    ...options,
  });
  t.after(() => controller.dispose());
  const matching = (id, part) => requests.filter(r => r.src === deskSceneThemes[id][part]);
  const resolve = (id, part, index=0) => matching(id,part)[index].resolve({src:deskSceneThemes[id][part]});
  const resolvePair = (id,index=0) => {resolve(id,'scene',index);resolve(id,'window',index);};
  return {controller,requests,states,shown,scheduled,cancelled,matching,resolve,resolvePair};
}

test('the explicit immutable manifest pairs exactly five scene renders and city windows', () => {
  assert.deepEqual(Object.keys(deskSceneThemes),ids);
  assert.ok(Object.isFrozen(deskSceneThemes));
  for(const id of ids){
    const theme=deskSceneThemes[id];assert.ok(Object.isFrozen(theme));
    assert.ok(theme.scene.endsWith(`/desk-f1-120/scenes/${id}-f1.png`));
    assert.ok(theme.window.endsWith(`/desk-f1-120/windows/${id}-f1.png`));
    assert.notEqual(theme.scene,theme.window);
  }
});

test('image preloader waits for decode and rejects empty or unavailable images', async () => {
  const decoded=defer(),image={naturalWidth:1600,naturalHeight:1000,decode:()=>decoded.promise};
  let ready=false;const pending=decodeSceneImage('scene.png',{imageFactory:()=>image}).then(value=>{ready=true;return value;});
  assert.equal(image.src,'scene.png');assert.equal(image.decoding,'async');await tick();assert.equal(ready,false);
  decoded.resolve();assert.equal(await pending,image);
  await assert.rejects(decodeSceneImage('empty.png',{imageFactory:()=>({naturalWidth:0,naturalHeight:0,decode:()=>Promise.resolve()})}),/empty/);
  await assert.rejects(decodeSceneImage('broken.png',{imageFactory:()=>({decode:()=>Promise.reject(new Error('decode failed'))})}),/decode failed/);
  await assert.rejects(decodeSceneImage('hung.png',{timeoutMs:5,imageFactory:()=>({decode:()=>new Promise(()=>{})})}),/timed out/);
});

test('both members must decode before a complete theme is presented', async t => {
  const f=fixture(t),pending=f.controller.select('comic');
  assert.deepEqual(f.states.map(s=>s.status),['loading']);assert.equal(f.requests.length,2);
  f.resolve('comic','scene');await tick();assert.deepEqual(f.shown,[]);assert.equal(f.controller.getState().status,'loading');
  f.resolve('comic','window');assert.deepEqual(await pending,{status:'ready',themeId:'comic'});
  assert.deepEqual(f.shown,['comic']);assert.deepEqual(f.states.map(s=>s.status),['loading','ready']);
});

test('out-of-order pair completion strictly preserves the last selected theme', async t => {
  const f=fixture(t),slow=f.controller.select('comic'),latest=f.controller.select('cyberpunk');
  f.resolvePair('cyberpunk');assert.equal((await latest).status,'ready');
  f.resolvePair('comic');assert.equal((await slow).status,'stale');
  assert.deepEqual(f.shown,['cyberpunk']);assert.deepEqual(f.states.map(s=>[s.status,s.themeId]),[['loading','comic'],['loading','cyberpunk'],['ready','cyberpunk']]);
});

test('a newer selection wins even when the old pair is already decoding in permanent DOM nodes', async t => {
  const gates={comic:defer(),pixel:defer()},paint=[];
  const f=fixture(t,{present:async(pair,isCurrent)=>{paint.push(pair.themeId);await gates[pair.themeId].promise;assert.equal(typeof isCurrent(),'boolean');}});
  const old=f.controller.select('comic');f.resolvePair('comic');await tick();assert.deepEqual(paint,['comic']);
  const latest=f.controller.select('pixel');f.resolvePair('pixel');await tick();gates.pixel.resolve();assert.equal((await latest).status,'ready');
  gates.comic.reject(new Error('old visible decode interrupted'));assert.equal((await old).status,'stale');
  assert.deepEqual(f.states.filter(s=>s.status==='ready').map(s=>s.themeId),['pixel']);assert.equal(f.states.some(s=>s.status==='error'),false);
});

test('a failed member never reveals a mixed pair, and retry reloads the failed selection', async t => {
  const f=fixture(t),pending=f.controller.select('blueprint');
  f.resolve('blueprint','scene');f.matching('blueprint','window')[0].reject(new Error('city unavailable'));
  assert.equal((await pending).status,'error');assert.deepEqual(f.shown,[]);assert.equal(f.controller.getState().themeId,'blueprint');
  const retry=f.controller.retry();assert.equal(f.requests.length,4);assert.equal(f.controller.getState().status,'loading');
  f.resolvePair('blueprint',1);assert.equal((await retry).status,'ready');assert.deepEqual(f.shown,['blueprint']);
});

test('old failures cannot remove a replacement cache entry or overwrite the latest status', async t => {
  const f=fixture(t),old=f.controller.select('retro'),retry=f.controller.retry();
  f.matching('retro','window')[0].reject(new Error('old failure'));f.resolve('retro','scene');assert.equal((await old).status,'stale');
  f.resolvePair('retro',1);assert.equal((await retry).status,'ready');
  const again=f.controller.select('retro');assert.equal((await again).status,'ready');assert.equal(f.requests.length,4);
  assert.equal(f.states.some(s=>s.status==='error'),false);
});

test('preloading and repeated selections share one successful pair without new image requests', async t => {
  const f=fixture(t),warm=f.controller.preload('pixel'),pending=f.controller.select('pixel');
  assert.equal(f.requests.length,2);f.resolvePair('pixel');await warm;await pending;
  await f.controller.preload('pixel');await f.controller.select('pixel');assert.equal(f.requests.length,2);
  assert.deepEqual(f.shown,['pixel','pixel']);
});

test('idle warming loads remaining pairs without changing visible state and stops after disposal', async t => {
  const f=fixture(t),pending=f.controller.select('comic');f.resolvePair('comic');await pending;
  assert.equal(f.scheduled.size,1);const [handle,callback]=f.scheduled.entries().next().value;f.scheduled.delete(handle);callback();
  assert.equal(f.requests.length,4);assert.equal(f.controller.getState().status,'ready');
  f.matching('cyberpunk','scene')[0].reject(new Error('background unavailable'));f.resolve('cyberpunk','window');await tick();
  assert.equal(f.states.some(s=>s.status==='error'),false);assert.equal(f.scheduled.size,1);
  f.controller.dispose();assert.equal(f.scheduled.size,0);assert.equal(f.cancelled.length,1);
});

test('disposal prevents late reveal/error notifications and ignores further work', async t => {
  const f=fixture(t),pending=f.controller.select('comic');f.controller.dispose();f.resolvePair('comic');
  assert.equal((await pending).status,'stale');assert.deepEqual(f.shown,[]);assert.equal(f.states.length,1);
  assert.equal((await f.controller.select('pixel')).status,'disposed');assert.equal((await f.controller.retry()).status,'disposed');
  assert.equal(await f.controller.preload('pixel'),null);assert.equal(f.requests.length,2);
});

test('unknown and prototype names cannot trigger requests or replace a current selection', async t => {
  const f=fixture(t);
  for(const id of ['watercolor','__proto__',null,{},''])assert.equal((await f.controller.select(id)).status,'ignored');
  assert.equal(await f.controller.preload('__proto__'),null);assert.equal(f.requests.length,0);assert.deepEqual(f.states,[]);
});

function node(){const attributes=new Map(),events=new Map();return{dataset:{},hidden:false,textContent:'',setAttribute:(k,v)=>attributes.set(k,v),getAttribute:k=>attributes.get(k),addEventListener:(k,v)=>events.set(k,v),removeEventListener:(k,v)=>{if(events.get(k)===v)events.delete(k);},events};}
test('DOM binding hides the old layer synchronously and reveals only after both permanent image nodes decode', async t => {
  const sceneGate=defer(),windowGate=defer();const layer=node(),status=node(),message=node(),retryButton=node();
  const sceneImage={naturalWidth:1600,naturalHeight:1000,decode:()=>sceneGate.promise},windowImage={naturalWidth:1586,naturalHeight:992,decode:()=>windowGate.promise};
  let subscriber,removed=false;const provider={subscribe(callback,{immediate}){subscriber=callback;if(immediate)callback({themeId:'comic'});return()=>{removed=true;};}};
  const originalMask='url(window-alpha.png)';layer.mask=originalMask;layer.camera='matrix(2,0,0,2,0,0)';
  const controller=mountDeskSceneThemes({layer,sceneImage,windowImage,status,message,retryButton,provider,loadImage:()=>Promise.resolve({}),scheduleIdle:()=>1,cancelIdle:()=>{}});t.after(()=>controller.dispose());
  assert.equal(layer.hidden,true);assert.equal(layer.getAttribute('aria-busy'),'true');assert.equal(status.hidden,false);
  await tick();assert.equal(sceneImage.src,deskSceneThemes.comic.scene);assert.equal(windowImage.src,deskSceneThemes.comic.window);
  sceneGate.resolve();await tick();assert.equal(layer.hidden,true);windowGate.resolve();await tick();assert.equal(layer.hidden,false);assert.equal(status.hidden,true);
  subscriber({themeId:'pixel'});assert.equal(layer.hidden,true);await tick();assert.equal(layer.hidden,false);assert.equal(layer.dataset.sceneTheme,'pixel');
  assert.equal(layer.mask,originalMask);assert.equal(layer.camera,'matrix(2,0,0,2,0,0)');
  controller.dispose();assert.equal(removed,true);assert.equal(retryButton.events.has('click'),false);
});

test('permanent image decode has a deadline and can be cancelled on selection or disposal', async t => {
  const image={naturalWidth:1600,naturalHeight:1000,decode:()=>new Promise(()=>{})};
  await assert.rejects(waitForSceneDecode(image,{timeoutMs:5}),/timed out/);
  const abort=new AbortController(),pending=waitForSceneDecode(image,{signal:abort.signal});abort.abort();
  await assert.rejects(pending,{name:'AbortError'});
  const signals=[],f=fixture(t,{present:(_,__,{signal})=>{signals.push(signal);return waitForSceneDecode(image,{signal});}});
  const first=f.controller.select('comic');f.resolvePair('comic');await tick();
  const second=f.controller.select('retro');assert.equal(signals[0].aborted,true);assert.equal((await first).status,'stale');
  f.resolvePair('retro');await tick();f.controller.dispose();assert.equal(signals[1].aborted,true);assert.equal((await second).status,'stale');
});

test('the shared window mask gates first reveal, retries after failure and stays cached across themes', async t => {
  const layer=node(),status=node(),message=node(),retryButton=node(),requests=[];
  const sceneImage={naturalWidth:1600,naturalHeight:1000,decode:()=>Promise.resolve()},windowImage={naturalWidth:1586,naturalHeight:992,decode:()=>Promise.resolve()};
  let subscriber;const provider={subscribe(callback){subscriber=callback;callback({themeId:'comic'});return()=>{};}};
  const controller=mountDeskSceneThemes({layer,sceneImage,windowImage,status,message,retryButton,provider,
    loadImage:src=>{const request={src,...defer()};requests.push(request);return request.promise;},scheduleIdle:()=>1,cancelIdle:()=>{},
  });t.after(()=>controller.dispose());
  const find=src=>requests.filter(r=>r.src===src);
  for(const r of requests.filter(r=>r.src!==deskWindowMask))r.resolve({});await tick();
  assert.equal(layer.hidden,true);assert.equal(sceneImage.src,undefined,'unmasked window must not be presented');
  find(deskWindowMask)[0].reject(new Error('mask unavailable'));await tick();assert.equal(controller.getState().status,'error');assert.equal(retryButton.hidden,false);
  const retry=controller.retry();assert.equal(find(deskWindowMask).length,2);
  for(const r of requests.slice(3))r.resolve({});await retry;assert.equal(layer.hidden,false);
  subscriber({themeId:'pixel'});for(const r of requests.filter(r=>r.src===deskSceneThemes.pixel.scene||r.src===deskSceneThemes.pixel.window))r.resolve({});await tick();
  assert.equal(layer.hidden,false);assert.equal(find(deskWindowMask).length,2,'a successful shared mask should not load again');
});

test('a permanent-node decode timeout exposes retry instead of leaving an endless loading screen', async t => {
  const layer=node(),status=node(),message=node(),retryButton=node();let hang=true;
  const sceneImage={naturalWidth:1600,naturalHeight:1000,decode:()=>hang?new Promise(()=>{}):Promise.resolve()},windowImage={naturalWidth:1586,naturalHeight:992,decode:()=>Promise.resolve()};
  const provider={subscribe(callback){callback({themeId:'comic'});return()=>{};}};
  const controller=mountDeskSceneThemes({layer,sceneImage,windowImage,status,message,retryButton,provider,decodeTimeoutMs:5,loadImage:()=>Promise.resolve({}),scheduleIdle:()=>1,cancelIdle:()=>{}});t.after(()=>controller.dispose());
  await new Promise(resolve=>setTimeout(resolve,15));assert.equal(layer.hidden,true);assert.equal(controller.getState().status,'error');assert.equal(retryButton.hidden,false);
  hang=false;await controller.retry();assert.equal(controller.getState().status,'ready');assert.equal(layer.hidden,false);assert.equal(retryButton.hidden,true);
});
