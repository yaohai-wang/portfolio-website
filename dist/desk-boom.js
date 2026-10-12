import { createBoomSound } from './desk-boom-audio.js';

const star = (tips, inner, phase = -.12) => {
  const points = Array.from({length:tips * 2}, (_, i) => {
    const angle = phase + i * Math.PI / tips;
    const radius = i % 2 ? inner : 1;
    return `${380 + Math.cos(angle) * 354 * radius},${210 + Math.sin(angle) * 174 * radius}`;
  });
  return `M${points.join('L')}Z`;
};
// Only the five UI themes own this decorative overlay.
const plates = {
  comic:star(15,.76),
  cyberpunk:'M29 128L137 118 198 47 280 78 327 19 385 71 558 47 520 107 731 129 671 195 742 242 627 261 568 359 487 322 436 396 372 337 189 359 230 302 21 284 83 221Z',
  pixel:'M44 92H120V52H640V92H716V328H640V368H120V328H44Z',
  blueprint:'M40 70H720V350H40Z',
  retro:'M44 64H716V332H470L420 378V332H44Z',
};

/** A decorative overlay; live scene and screen modules remain untouched. */
export function createDeskBoom({app, trigger, soundButton}) {
  const sound = createBoomSound();
  let muted = false;
  try { muted = localStorage.getItem('desk-boom-muted') === 'true'; } catch { /* Private browsing. */ }
  sound.setMuted(muted);
  const effect = document.createElement('div');
  effect.className = 'desk-boom';
  effect.hidden = true;
  effect.setAttribute('aria-hidden','true');
  const rays = Array.from({length:12}, (_, i) => {
    const a = i * Math.PI / 6;
    return `<path d="M${380 + Math.cos(a) * 326} ${210 + Math.sin(a) * 149}l${Math.cos(a) * 45} ${Math.sin(a) * 34}"/>`;
  }).join('');
  const particles = Array.from({length:14}, (_, i) => {
    const a = i * Math.PI / 7 + .1;
    const x = 380 + Math.cos(a) * 352, y = 210 + Math.sin(a) * 187;
    return i % 2 ? `<circle cx="${x}" cy="${y}" r="${3 + i % 4}"/>` : `<path d="M${x} ${y-7}l5 7-5 7-5-7Z"/>`;
  }).join('');
  effect.innerHTML = `<svg class="boom-art" viewBox="0 0 760 420" aria-hidden="true" focusable="false">
    <defs>
      <filter id="desk-boom-rough" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".035 .12" numOctaves="2" seed="12" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter>
      <filter id="desk-boom-wash" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".025 .06" numOctaves="2" seed="8" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="9"/><feGaussianBlur stdDeviation=".55"/></filter>
      <pattern id="desk-boom-material" width="380" height="210" patternUnits="userSpaceOnUse"><image class="boom-material-image" width="380" height="210" preserveAspectRatio="none"/></pattern>
      <pattern id="desk-boom-grain" width="10" height="10" patternUnits="userSpaceOnUse"><circle class="boom-grain-dots" cx="3" cy="3" r="1.6"/><path class="boom-grain-lines" d="M-2 2L2-2M0 10L10 0M8 12L12 8"/><path class="boom-grain-scratches" d="M0 3L6 2M4 8L10 7"/></pattern>
    </defs>
    <g class="boom-rays">${rays}</g>
    <ellipse class="boom-ring" cx="380" cy="210" rx="307" ry="152"/>
    <path class="boom-plate-shadow"/><path class="boom-plate"/><path class="boom-plate-texture" fill="url(#desk-boom-material)"/>
    <g class="boom-ornament"><ellipse cx="380" cy="210" rx="313" ry="143"/><ellipse cx="380" cy="210" rx="302" ry="134"/><path d="M380 51V93M380 327V368M37 210H76M684 210H723M146 97L168 113M593 307L615 324M146 323L168 306M593 111L615 95"/></g>
    <path class="boom-drips" d="M150 260v47q5 14 10 0v-33m66-5v63q5 15 10 0v-60m315-10v43q5 14 10 0v-39m48-7v25q5 12 10 0v-30"/>
    <g class="boom-lettering">
      <text class="boom-type-shadow" x="380" y="250" text-anchor="middle" textLength="610" lengthAdjust="spacingAndGlyphs">BOOM-BOOM</text>
      <text class="boom-type" x="380" y="250" text-anchor="middle" textLength="610" lengthAdjust="spacingAndGlyphs">BOOM-BOOM</text>
      <text class="boom-type-grain" x="380" y="250" text-anchor="middle" textLength="610" lengthAdjust="spacingAndGlyphs" fill="url(#desk-boom-grain)">BOOM-BOOM</text>
    </g>
    <g class="boom-particles">${particles}</g>
  </svg>`;
  app.append(effect);
  let timer;
  let currentTheme;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function setTheme(style) {
    if (currentTheme === style) return;
    currentTheme = style;
    for (const plate of effect.querySelectorAll('.boom-plate,.boom-plate-shadow,.boom-plate-texture')) {
      plate.setAttribute('d', plates[style] || plates.comic);
    }
    const texture = Object.hasOwn(plates, style) ? style : 'comic';
    effect.querySelector('.boom-material-image').setAttribute('href',`./assets/ui-boom/${texture}.svg`);
  }
  function clear() {
    clearTimeout(timer);
    effect.classList.remove('is-playing');
    effect.hidden = true;
  }
  function play() {
    clear();
    setTheme(document.documentElement.dataset.uiTheme || 'comic');
    const bounds = trigger.getBoundingClientRect(), parent = app.getBoundingClientRect();
    const width = Math.min(580, Math.max(340, parent.width * .46), parent.width - 24);
    const height = width * 420 / 760;
    const clamp = (value, min, max) => Math.max(min,Math.min(max,value));
    const x = clamp(bounds.x + bounds.width / 2 - parent.x,width / 2 + 12,parent.width - width / 2 - 12);
    const y = clamp(bounds.y + bounds.height / 2 - parent.y,height / 2 + 24,parent.height - height / 2 - 24);
    effect.style.left = `${x}px`;
    effect.style.top = `${y}px`;
    effect.style.width = `${width}px`;
    effect.hidden = false;
    void effect.offsetWidth;
    effect.classList.add('is-playing');
    timer = setTimeout(clear,reducedMotion.matches ? 500 : 940);
    // Start/resume Web Audio within this click, without waiting for scene assets.
    void sound.play();
  }
  function reflectSound() {
    soundButton.setAttribute('aria-pressed',String(!muted));
    soundButton.setAttribute('aria-label',muted ? '开启切换音效' : '关闭切换音效');
    soundButton.title = muted ? '切换音效：已静音' : '切换音效：已开启';
  }
  function toggleSound() {
    muted = !muted;
    sound.setMuted(muted);
    try { localStorage.setItem('desk-boom-muted',String(muted)); } catch { /* Optional preference. */ }
    reflectSound();
  }
  soundButton.addEventListener('click',toggleSound);
  reflectSound();
  setTheme(document.documentElement.dataset.uiTheme || 'comic');
  return {play,clear,setTheme,dispose(){clear();sound.dispose();soundButton.removeEventListener('click',toggleSound);effect.remove();}};
}
