import { createIllustrationRig } from './illustrated-rig.js';
import { sampleEntrance, sampleGreeting, ENTRANCE_DURATION, GREETING_DURATION } from './illustrated-physics.js';

const $ = selector => document.querySelector(selector);
const preview = $('#preview'), shadow = $('#preview-shadow');
const controls = [...document.querySelectorAll('button, select, input')];
const kindSelect = $('#motion-kind'), slider = $('#motion-time');
const state = $('#motion-state'), poseData = $('#pose-data');
let rig, frame = null, kind = 'entrance', time = ENTRANCE_DURATION;
let lastPhase = '', playing = false;
const labels = { slit:'黑洞裂隙', reach:'伸手', pull:'向两侧拉开', anticipation:'蓄力', airborne:'跃出', landing:'落地缓冲', settle:'惯性收尾', idle:'原画站姿', raise:'抬手', wave:'挥手' };
const duration = () => kind === 'entrance' ? ENTRANCE_DURATION : GREETING_DURATION;
const sample = value => (kind === 'entrance' ? sampleEntrance : sampleGreeting)(value);

function updateShadow(element, pose) {
  element.style.setProperty('--shadow-scale', pose.shadowScale);
  element.style.setProperty('--shadow-opacity', pose.shadowOpacity);
}

function stop() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  playing = false;
}

function show(value) {
  time = Math.max(0, Math.min(duration(), value));
  const pose = sample(time);
  rig.render(pose, { entrance: kind === 'entrance', depth: pose.depthScale });
  updateShadow(shadow, pose);
  slider.value = time;
  $('#exact-time').value = time.toFixed(2);
  $('#time-label').textContent = `${time.toFixed(2)} 秒`;
  document.body.dataset.running = String(playing);
  document.body.dataset.phase = pose.phase;
  document.body.dataset.motion = kind;
  document.body.dataset.neutral = String(pose.phase === 'idle');
  const status = `${playing ? '播放中' : '已暂停'} · ${labels[pose.phase] || pose.phase}`;
  if (lastPhase !== status) { state.textContent = status; lastPhase = status; }
  poseData.textContent = `t=${time.toFixed(2)}s · ${pose.grounded ? '脚底接地' : '腾空'} · 高度 ${pose.rootY.toFixed(4)}H · 屈膝 ${pose.crouch.toFixed(2)} · phase=${pose.phase}`;
}

function selectKind(next) {
  stop();
  kind = next;
  kindSelect.value = kind;
  slider.max = duration();
  $('#exact-time').max = duration();
}

function play(next) {
  selectKind(next);
  playing = true;
  const start = performance.now();
  const step = timestamp => {
    const elapsed = (timestamp - start) / 1000;
    if (elapsed >= duration()) {
      stop();
      show(duration());
      return;
    }
    show(elapsed);
    frame = requestAnimationFrame(step);
  };
  show(0);
  frame = requestAnimationFrame(step);
}

function addFrame({ title, seconds, greeting = false, original = false }, master) {
  const figure = document.createElement('figure');
  const frameBox = document.createElement('div');
  frameBox.className = 'frame';
  const floor = document.createElement('div'); floor.className = 'floor'; floor.setAttribute('aria-hidden', 'true');
  const dropShadow = document.createElement('div'); dropShadow.className = 'shadow'; dropShadow.setAttribute('aria-hidden', 'true');
  frameBox.append(floor, dropShadow);
  const pose = (greeting ? sampleGreeting : sampleEntrance)(seconds);
  if (original) {
    const image = master.cloneNode(); image.className = 'original'; image.alt = '未变形的原始人物插画';
    frameBox.append(image);
  } else {
    // One cached rig supplies all stills, avoiding one full texture set per card.
    rig.render(pose, { entrance: !greeting, depth: pose.depthScale });
    const canvas = document.createElement('canvas'); canvas.width = 2048; canvas.height = 2048;
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', title);
    canvas.getContext('2d').drawImage(preview, 0, 0);
    canvas.dataset.phase = pose.phase;
    canvas.dataset.time = seconds;
    frameBox.append(canvas);
  }
  updateShadow(dropShadow, pose);
  const caption = document.createElement('figcaption');
  caption.append(document.createTextNode(title));
  const metadata = document.createElement('small');
  metadata.textContent = original ? '原始插画 · 对比最终站姿与五官' : `${seconds.toFixed(2)}s · ${pose.phase} · ${pose.grounded ? '接地' : '腾空'}`;
  caption.append(metadata); figure.append(frameBox, caption); $('#contact-sheet').append(figure);
}

try {
  const original = new Image(), clean = new Image();
  original.decoding = 'async'; clean.decoding = 'async';
  original.src = './assets/character-illustrated-v1.png';
  clean.src = './assets/character-motion-clean-v1.png';
  await Promise.all([original.decode(), clean.decode()]);
  rig = createIllustrationRig(preview, original, clean);
  [
    { title:'01 · 伸手接近裂隙', seconds:.65 },
    { title:'02 · 拉开黑洞', seconds:1.45 },
    { title:'03 · 屈膝蓄力', seconds:2.02 },
    { title:'04 · 跃出最高点', seconds:2.62 },
    { title:'05 · 落地缓冲', seconds:3.19 },
    { title:'06 · 动作结束站姿', seconds:5.4 },
    { title:'07 · 挥手招呼', seconds:1.1, greeting:true },
    { title:'08 · 挥手结束站姿', seconds:2.8, greeting:true },
    { title:'09 · 原画对照', seconds:5.4, original:true },
  ].forEach(item => addFrame(item, original));
  controls.forEach(control => { control.disabled = false; });
  $('#play-entrance').addEventListener('click', () => play('entrance'));
  $('#play-greeting').addEventListener('click', () => play('greeting'));
  $('#reset').addEventListener('click', () => { stop(); show(duration()); });
  kindSelect.addEventListener('change', () => { selectKind(kindSelect.value); show(0); });
  slider.addEventListener('input', () => { stop(); show(Number(slider.value)); });
  $('#exact-time').addEventListener('change', event => { stop(); show(Number(event.target.value)); });
  $('#seek-time').addEventListener('click', () => { stop(); show(Number($('#exact-time').value)); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { stop(); show(time); } });
  window.addEventListener('pagehide', stop, { once:true });
  show(ENTRANCE_DURATION);
} catch (error) {
  state.textContent = '动作素材载入失败，请刷新重试。';
  state.classList.add('error');
  poseData.textContent = error.message;
  document.body.dataset.running = 'false';
  document.body.dataset.phase = 'error';
}
