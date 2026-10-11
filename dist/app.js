import { CONTENT, UI, IDS } from './content.js';
import { icon, ICONS } from './icons.js';
import { EXPERIENCE } from './experience-copy.js';

const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>[...root.querySelectorAll(s)];
const esc = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const contacts={email:'xxcsyar@gmail.com',wechat:'Yaooioo'};
const locales=['zh-CN','en','ja'];
let locale='zh-CN';
try{const stored=localStorage.getItem('yaohai-locale');if(locales.includes(stored))locale=stored;}catch{}
let panelState=null,trigger=null,triggerKey=null,scene=null,sceneState='loading',sceneRequest=0,toastTimer;
let panelHasSceneFocus=false, transitionEpoch=0, transitioning=false, introPlaying=false;
const experience=key=>EXPERIENCE[locale][key];
const mobile=matchMedia('(max-width: 900px)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let motionOverride=null;
try{const saved=localStorage.getItem('yaohai-motion');if(saved==='reduce'||saved==='full')motionOverride=saved==='reduce';}catch{}
const prefersReduced=()=>motionOverride??reduced.matches;

function hydrateIcons(root=document){$$('[data-icon]',root).forEach(el=>el.innerHTML=icon(el.dataset.icon));}
function symbol(id){return `<span class="project-symbol ${id}">${icon(ICONS[id])}</span>`;}
function ui(key){return UI[locale][key]||EXPERIENCE[locale][key]||key;}
function displayUI(){
 document.documentElement.lang=locale;document.title=experience('title');document.documentElement.classList.toggle('reduce-motion',prefersReduced());
 $('.skip-link').textContent=experience('skipScene');
 $$('.language-switch').forEach(el=>el.setAttribute('aria-label',experience('language')));
 $$('[data-ui]').forEach(el=>{if(UI[locale][el.dataset.ui])el.textContent=UI[locale][el.dataset.ui];});
 $$('[data-experience]').forEach(el=>el.textContent=experience(el.dataset.experience));
 $$('[data-lang]').forEach(b=>{b.classList.toggle('active',b.dataset.lang===locale);b.setAttribute('aria-pressed',String(b.dataset.lang===locale));});
 $('.character-stage').setAttribute('aria-label',experience('scene'));
 $('#scene').setAttribute('aria-label',experience('scene'));
 $('#explore-button').setAttribute('aria-label',ui('name')+' · '+experience('menu'));
 $('#explore-button').title=experience('menu');
 $('#intro-skip').textContent=experience('skip');
 $('#transition-cancel').setAttribute('aria-label',experience('cancel'));
 $$('[data-action="close"]').forEach(b=>b.setAttribute('aria-label',ui('close')));
 $$('[data-action="panel-back"]').forEach(b=>b.setAttribute('aria-label',ui('back')));
 $$('[data-action="reset"]').forEach(b=>b.setAttribute('aria-label',ui('reset')));
 $$('[data-action="rotate-left"]').forEach(b=>b.setAttribute('aria-label',experience('left')));
 $$('[data-action="rotate-right"]').forEach(b=>b.setAttribute('aria-label',experience('right')));
 $('.fallback-character').alt=experience('faceAlt');
 $('#scene-fallback p').textContent=experience('error');
 document.querySelector('meta[name="description"]').content=ui('intro');
 if(panelState)renderPanel(false);
 scene?.setLabels(Object.fromEntries(IDS.map(id=>[id,CONTENT[locale][id].title])));
}
function menuMarkup(){
 return `<div class="panel-eyebrow"><span>${esc(ui('eyebrow'))}</span></div><h2 id="panel-title" tabindex="-1">${esc(ui('name'))}</h2><p class="menu-greeting">${esc(ui('intro'))}<br>${esc(experience('menuIntro'))}</p><div class="chapter-list">${IDS.map((id,i)=>{const c=CONTENT[locale][id];return `<button class="group-item" data-open="${id}" data-source="badge">${symbol(id)}<span class="group-text"><strong>${esc(c.title)}</strong><small>${esc(c.status)}</small></span>${icon('up-right')}</button>`;}).join('')}</div><div class="menu-groups"><button data-group="work">${esc(ui('navWork'))}</button><button data-group="experience">${esc(ui('navExperience'))}</button><button data-group="about">${esc(ui('navAbout'))}</button></div><div class="menu-footer"><button data-action="wave">${esc(experience('greet'))}</button><button data-action="replay-intro">${esc(experience('replay'))}</button><button data-action="design">${esc(experience('design'))}</button><button data-action="motion" aria-pressed="${prefersReduced()}">${esc(experience('motion'))}${prefersReduced()?' ✓':''}</button><button class="contact-menu" data-action="contact">${esc(ui('contact'))} ↗</button></div>`;
}
function setLanguage(next){
 if(!locales.includes(next)||next===locale)return;
 const scroll=$('#panel-body').scrollTop;
 const currentSection=$$('.content-section',$('#panel-body')).find(el=>el.offsetTop-$('#panel-body').offsetTop<=scroll+4&&el.offsetTop+el.offsetHeight-$('#panel-body').offsetTop>scroll);
 const key=currentSection?.dataset.section;
 locale=next;
 try{localStorage.setItem('yaohai-locale',next);}catch{}
 displayUI();
 if(key){const section=$(`[data-section="${key}"]`,$('#panel-body'));if(section)$('#panel-body').scrollTop=Math.max(0,section.offsetTop-$('#panel-body').offsetTop);}else $('#panel-body').scrollTop=scroll;
}
function cardMarkup(id){
 const c=CONTENT[locale][id];
 return `<div class="panel-eyebrow">${symbol(id)}<span>${esc(c.kicker)}</span></div><h2 id="panel-title" tabindex="-1">${esc(c.title)}</h2><span class="panel-status">${esc(c.status)}</span><p class="panel-summary">${esc(c.summary)}</p>${c.facts.length?`<div class="panel-facts" style="grid-template-columns:repeat(${Math.min(c.facts.length,3)},minmax(0,1fr))">${c.facts.map(f=>`<div class="panel-fact"><strong>${esc(f.value)}</strong><span>${esc(f.label)}</span></div>`).join('')}</div>`:''}<div class="panel-tags">${c.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>${c.sections.map(s=>`<section class="content-section" data-section="${s.id}"><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></section>`).join('')}<button class="panel-next" data-action="contact"><span>${esc(experience('next'))}</span>${icon('arrow')}</button>`;
}
function groupMarkup(group){
 const title=group==='work'?ui('navWork'):group==='experience'?ui('navExperience'):ui('navAbout');
 const desc=experience(group+'Intro');
 return `<div class="panel-eyebrow">${icon(group==='work'?'spark':group==='experience'?'structure':'intj')}<span>${esc(ui('name'))}</span></div><h2 id="panel-title" tabindex="-1">${esc(title)}</h2><p class="group-description">${esc(desc)}</p>${IDS.filter(id=>CONTENT[locale][id].category===group).map(id=>{const c=CONTENT[locale][id];return `<button class="group-item" data-open="${id}" data-source="badge">${symbol(id)}<span class="group-text"><strong>${esc(c.title)}</strong><small>${esc(c.status)}</small></span>${icon('up-right')}</button>`;}).join('')}`;
}
function contactMarkup(){
 return `<div class="panel-eyebrow">${icon('mail')}<span>${esc(ui('name'))}</span></div><h2 id="panel-title" tabindex="-1">${esc(ui('contactTitle'))}</h2><p class="panel-summary">${esc(ui('contactIntro'))}</p><div class="contact-ornament" aria-hidden="true">hello.</div><div class="contact-row">${icon('mail')}<div class="contact-value"><small>${esc(ui('email'))}</small><a href="mailto:${contacts.email}">${contacts.email}</a></div><button class="copy-button" data-copy="email" aria-label="${esc(ui('copy'))} ${esc(ui('email'))}">${icon('copy')}</button></div><div class="contact-row">${icon('wechat')}<div class="contact-value"><small>${esc(ui('wechat'))}</small><strong>${contacts.wechat}</strong></div><button class="copy-button" data-copy="wechat" aria-label="${esc(ui('copy'))} ${esc(ui('wechat'))}">${icon('copy')}</button></div><div id="copy-fallback" class="copy-fallback" hidden></div>`;
}
function renderPanel(focus=true){
 if(!panelState)return;
 const panel=$('#detail-panel'),body=$('#panel-body');
 const section=panelState.kind==='card'?CONTENT[locale][panelState.id].category:panelState.kind==='group'?panelState.group:panelState.kind;
 $('#panel-section-label').textContent=section==='work'?ui('navWork'):section==='experience'?ui('navExperience'):section==='about'?ui('navAbout'):section==='design'?experience('design'):section==='menu'?experience('explore'):ui('contact');
 body.innerHTML=panelState.kind==='card'?cardMarkup(panelState.id):panelState.kind==='group'?groupMarkup(panelState.group):panelState.kind==='menu'?menuMarkup():panelState.kind==='design'?`<h2 id="panel-title" tabindex="-1">${esc(experience('design'))}</h2><p class="panel-summary">${esc(experience('designIntro'))}</p><img class="design-character" src="./assets/character-illustrated-v1.png" alt="${esc(experience('designAlt'))}"><p class="design-note">${esc(experience('designNote'))}</p><figure class="design-face-reference"><h3>${esc(experience('faceTitle'))}</h3><img class="design-face" src="./assets/character-face-likeness-v8.png" width="1145" height="1374" loading="lazy" decoding="async" fetchpriority="low" alt="${esc(experience('faceAlt'))}"><figcaption class="design-note">${esc(experience('faceNote'))}</figcaption></figure>`:contactMarkup();
 $('.panel-back').hidden=panelState.kind==='menu';
 panel.hidden=false;document.body.classList.add('has-panel');syncModal();
 if(focus){body.scrollTop=0;requestAnimationFrame(()=>$('#panel-title')?.focus({preventScroll:true}));}
}
function syncModal(){
 const opened=!!panelState;
 $('#site-shell').inert=opened||transitioning;
 $('#panel-backdrop').hidden=!opened;
 scene?.setInteractive(!opened&&!transitioning&&!introPlaying);
 scene?.setOcclusion(null);
}
function hidePanel(){
 panelState=null;$('#detail-panel').hidden=true;document.body.classList.remove('has-panel');syncModal();
}
function setTransition(value){
 transitioning=value;document.body.classList.toggle('transitioning',value);$('#transition-cancel').hidden=!value;
 if(!value)document.documentElement.style.setProperty('--focus-blur',0);
 else $('#transition-cancel').focus({preventScroll:true});
 syncModal();
}
function finishIntro(){
 const skipHadFocus=document.activeElement===$('#intro-skip');
 introPlaying=false;document.body.classList.remove('intro-playing','scene-loading');$('#intro-skip').hidden=true;syncModal();
 if(skipHadFocus)scene?.focusHome?.();
}
function rememberTrigger(element){
 trigger=element||document.activeElement;
 triggerKey=trigger?.dataset.open?{type:'open',value:trigger.dataset.open}:trigger?.dataset.group?{type:'group',value:trigger.dataset.group}:trigger?.dataset.action?{type:'action',value:trigger.dataset.action}:trigger?.tagName==='CANVAS'?{type:'canvas'}:null;
}
async function openCard(id,source='navigation',element){
 if(!IDS.includes(id))return;
 if(!panelState&&!transitioning)rememberTrigger(element);
 const epoch=++transitionEpoch;
 if(source==='badge'&&scene&&sceneState==='ready'){
  if(introPlaying)scene.skipIntro?.();hidePanel();setTransition(true);panelHasSceneFocus=true;
 // Approach the painted embroidery before dissolving into the reading panel.
  const completed=await scene.focus(id);
  if(epoch!==transitionEpoch)return;
  if(completed===false){setTransition(false);return;}
  setTransition(false);
 }else{cancelTransition(false);scene?.setSelected(id);}
 panelState={kind:'card',id};renderPanel();
}
function cancelTransition(restore=true){
 ++transitionEpoch;
 if(transitioning){setTransition(false);if(restore)scene?.restore();panelHasSceneFocus=false;}
}
function openMenu(element){
 cancelTransition();if(introPlaying)scene?.skipIntro?.();
 if(!panelState)rememberTrigger(element);
 panelState={kind:'menu'};renderPanel();
}
function openGroup(group,element){
 if(!['work','experience','about'].includes(group))return;
 cancelTransition();if(introPlaying)scene?.skipIntro?.();
 if(!panelState)rememberTrigger(element);
 panelState={kind:'group',group};renderPanel();
}
function openContact(element){
 cancelTransition();if(introPlaying)scene?.skipIntro?.();
 if(!panelState)rememberTrigger(element);
 panelState={kind:'contact'};renderPanel();
}
function closePanel({restore=true}={}){
 cancelTransition(restore);
 if(!panelState){syncModal();return;}
 hidePanel();
 const returning=restore&&panelHasSceneFocus?scene?.restore():null;
 panelHasSceneFocus=false;scene?.setSelected(null);
 let destination=trigger?.isConnected?trigger:null;
 if(!destination&&triggerKey){destination=triggerKey.type==='canvas'?$('#scene canvas'):$(`[data-${triggerKey.type}="${triggerKey.value}"]`,$('#site-shell'));}
 const focusTarget=destination||$('#explore-button');
 if(returning&&focusTarget.disabled){
  scene?.focusHome?.();
  const stageFocus=document.activeElement;
  returning.then(completed=>{if(completed&&!panelState&&!transitioning&&document.activeElement===stageFocus&&focusTarget.isConnected)focusTarget.focus({preventScroll:true});});
 }else focusTarget.focus?.({preventScroll:true});
 trigger=null;triggerKey=null;
}
function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,3500);}
async function copyContact(key,button){
 const value=contacts[key];if(!value)return;
 try{if(!navigator.clipboard?.writeText)throw new Error('unavailable');await navigator.clipboard.writeText(value);toast(ui('copied'));button.innerHTML=icon('check');setTimeout(()=>{if(button.isConnected)button.innerHTML=icon('copy');},1800);}
 catch{toast(ui('copyFailed'));const fallback=$('#copy-fallback');if(fallback){fallback.hidden=false;fallback.textContent=`${experience('copyManual')} ${value}`;const range=document.createRange();range.selectNodeContents(fallback);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);}}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.lang){setLanguage(b.dataset.lang);return;}
 if(b.dataset.open){openCard(b.dataset.open,b.dataset.source,b);return;}
 if(b.dataset.group){openGroup(b.dataset.group,b);return;}
 if(b.dataset.copy){copyContact(b.dataset.copy,b);return;}
 switch(b.dataset.action){
  case 'home': case 'reset':closePanel({restore:false});scene?.reset();break;
  case 'explore':openMenu(b);break;
  case 'contact':openContact(b);break;
  case 'skip-intro':scene?.skipIntro?.();scene?.focusHome?.();break;
  case 'replay-intro':closePanel({restore:false});scene?.replayIntro?.();break;
  case 'wave':closePanel({restore:false});scene?.playAction?.('wave');break;
  case 'cancel-transition':cancelTransition();scene?.focusHome?.();break;
  case 'design':if(!panelState)rememberTrigger(b);panelState={kind:'design'};renderPanel();break;
  case 'close':closePanel();break;
  case 'panel-back':openMenu(b);break;
  case 'rotate-left':scene?.rotate(-.45);break;
  case 'rotate-right':scene?.rotate(.45);break;
  case 'motion':motionOverride=!prefersReduced();try{localStorage.setItem('yaohai-motion',motionOverride?'reduce':'full');}catch{}scene?.setReducedMotion(prefersReduced());document.documentElement.classList.toggle('reduce-motion',prefersReduced());renderPanel(false);$('[data-action="motion"]')?.focus({preventScroll:true});break;
  case 'retry':initializeScene();break;
 }
});
$('#panel-backdrop').addEventListener('click',()=>closePanel());
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(transitioning){e.preventDefault();cancelTransition();scene?.focusHome?.();return;}if(panelState){e.preventDefault();closePanel();return;}if(introPlaying){e.preventDefault();scene?.skipIntro?.();scene?.focusHome?.();return;}}
 if(e.key==='Tab'&&transitioning){e.preventDefault();$('#transition-cancel').focus();return;}
 if(e.key==='Tab'&&panelState){
  const items=$$('button:not([hidden]),a[href],[tabindex="0"]',$('#detail-panel')).filter(el=>el.getClientRects().length&&!el.disabled);
  const first=items[0],last=items.at(-1);
  if(e.shiftKey&&(document.activeElement===first||document.activeElement.id==='panel-title'||!$('#detail-panel').contains(document.activeElement))){e.preventDefault();last?.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
 }
});
mobile.addEventListener('change',syncModal);
reduced.addEventListener('change',()=>{scene?.setReducedMotion(prefersReduced());document.documentElement.classList.toggle('reduce-motion',prefersReduced());if(panelState?.kind==='menu')renderPanel(false);});

async function initializeScene(){
 const request=++sceneRequest;
 cancelTransition();scene?.dispose();scene=null;sceneState='loading';document.body.classList.add('scene-loading');
 $('#scene-status').hidden=false;$('#scene-fallback').hidden=true;
 try{
  const {createScene}=await import('./illustrated-scene.js');
  if(request!==sceneRequest)return;
  scene=createScene($('#scene'),{
   reducedMotion:prefersReduced(),
   intro:!panelState,
   labels:Object.fromEntries(IDS.map(id=>[id,CONTENT[locale][id].title])),
   onSelect:(id,element)=>openCard(id,'badge',element||document.activeElement),
   onIntroStart:()=>{if(request!==sceneRequest)return;introPlaying=true;document.body.classList.add('intro-playing');$('#intro-skip').hidden=false;},
   onIntroEnd:()=>{if(request===sceneRequest)finishIntro();},
   onIntroPhase:phase=>{if(request===sceneRequest)$('#scene').dataset.introPhase=phase;},
   onTransitionProgress:p=>{if(request===sceneRequest&&transitioning)document.documentElement.style.setProperty('--focus-blur',String(Math.pow(Math.max(0,Math.min(1,p)),3)*18));},
   onHover:(id,x,y)=>{const tip=$('#scene-tooltip');tip.hidden=!id;if(id){tip.textContent=CONTENT[locale][id].title;tip.style.left=`${Math.max(10,Math.min(x+12,$('#scene').clientWidth-190))}px`;tip.style.top=`${Math.max(10,y-40)}px`;}},
   onError:()=>{if(request===sceneRequest)sceneFailure();},
   onReady:()=>{if(request===sceneRequest){sceneState='ready';$('#scene-status').hidden=true;$('#scene-fallback').hidden=true;document.body.classList.remove('scene-loading');if(panelState)queueMicrotask(()=>scene?.skipIntro?.());}}
  });
  syncModal();
 }catch(error){console.error('Scene initialization failed:',error);sceneFailure();}
}
function sceneFailure(){sceneState='error';cancelTransition();finishIntro();$('#scene-status').hidden=true;$('#scene-fallback').hidden=false;$('#scene-fallback p').textContent=experience('error');}

hydrateIcons();displayUI();
const initialId=location.hash.slice(1);if(IDS.includes(initialId))openCard(initialId);
// Text navigation remains available while the illustration is loading.
requestAnimationFrame(()=>setTimeout(initializeScene,0));
