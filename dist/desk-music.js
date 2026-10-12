import { createMusicPlayer, fmtTime, MUSIC_PLAYLIST_URL, MUSIC_PLAYLIST_ID } from './desk-music-player.js';

const paths = {
  play: 'm8 5 11 7-11 7Z', pause: 'M8 5v14M16 5v14', prev: 'M5 5v14m14-14L8 12l11 7Z',
  next: 'M19 5v14M5 5l11 7-11 7Z', shuffle: 'M3 7h3c5 0 7 10 12 10h3m-4-4 4 4-4 4M3 17h3c2 0 3-2 4-4m3-2c2-3 3-4 5-4h3m-4-4 4 4-4 4',
  repeat: 'm17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14-1v3a2 2 0 0 1-2 2H3',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
function element(tag, className, text) { const el = document.createElement(tag); el.className = className; if (text !== undefined) el.textContent = text; return el; }

export function initDeskMusic({ trigger, panels, focusQuad }) {
  const player = createMusicPlayer();
  let data = null, fetchState = 'idle', fetched = false, request = null, destroyed = false;
  let panel, oldTrack = '', oldDead = '', renderedTracks = null;
  const dialog = element('dialog', 'music-dialog');
  dialog.setAttribute('aria-labelledby', 'music-title');
  dialog.innerHTML = `<div class="music-body">
    <header class="music-heading"><div><p class="music-eyebrow">A LITTLE SOUNDTRACK TO MY WORLD</p><h2 id="music-title">我的音乐台</h2></div><span class="music-source">网易云音乐</span></header>
    <div class="music-hero"><div class="music-cover"><div class="music-cover-fallback" aria-hidden="true"><small>KAI SELECTS</small><strong>ON<br>AIR.</strong><small>はなび</small></div><img alt="" hidden></div><div><p class="music-status" role="status" aria-live="polite">待播放</p><h3 class="music-track-title">はなび</h3><p class="music-artist">ouuyokai_ 的歌单</p><p class="music-album"></p></div></div>
    <div class="music-progress"><span class="music-time">0:00</span><input class="music-seek" type="range" min="0" max="1" value="0" step="1" aria-label="播放进度"><span class="music-duration">0:00</span></div>
    <div class="music-transport"><button type="button" data-music="shuffle" aria-label="随机播放" aria-pressed="false">${icon('shuffle')}</button><button type="button" data-music="prev" aria-label="上一首">${icon('prev')}</button><button type="button" class="music-play" data-music="play" aria-label="播放">${icon('play')}</button><button type="button" data-music="next" aria-label="下一首">${icon('next')}</button><button type="button" data-music="repeat" aria-label="循环模式：列表循环" aria-pressed="true">${icon('repeat')}<span class="music-repeat-one" hidden>1</span></button></div>
    <label class="music-volume">音量<input type="range" min="0" max="100" value="50" step="1" aria-label="音乐音量"><span>50%</span></label>
    <div class="music-notice"><div><strong class="music-notice-title">正在读取歌单</strong><p class="music-note" role="status" aria-live="polite"></p></div><div class="music-notice-actions"><button type="button" class="music-retry">重试</button><a class="music-original" href="${MUSIC_PLAYLIST_URL}" target="_blank" rel="noopener noreferrer">原歌单 ↗</a></div></div>
    <div class="music-list-heading"><h3>はなび</h3><span class="music-count"></span></div>
    <ol class="music-queue" aria-label="歌曲列表"></ol><p class="music-empty">歌单暂时无法读取。你仍可前往网易云收听《はなび》。</p>
    <footer class="music-foot"><span>返回桌面后，音乐继续播放</span><a href="${MUSIC_PLAYLIST_URL}" target="_blank" rel="noopener noreferrer">在网易云中打开 ↗</a></footer>
    <p class="music-updated"></p></div>`;
  const mini = element('section', 'music-mini'); mini.hidden = true; mini.setAttribute('aria-label', '音乐播放条');
  mini.innerHTML = `<div class="music-mini-info"><span>KAI / ON AIR</span><strong></strong></div><button type="button" class="music-play" aria-label="播放">${icon('play')}</button><button type="button" class="music-mini-open">打开音乐台</button>`;
  document.body.append(mini);
  const q = s => dialog.querySelector(s), cover = q('.music-cover img');
  function setMini(show) { mini.hidden = !show; document.body.classList.toggle('music-mini-visible', show); }
  cover.addEventListener('error', () => { cover.hidden = true; });
  try { const volume = localStorage.getItem('desk-music-volume'); if (volume !== null && Number.isFinite(Number(volume))) player.setVolume(Number(volume)); } catch {}

  function draw(state) {
    const tracks = state.tracks, track = tracks[state.index], hasTracks = tracks.length > 0;
    const busy = state.status === 'loading', playing = state.status === 'playing';
    const labels = { idle: '待播放', loading: '正在加载音源', playing: '正在播放', paused: '已暂停', ended: '播放结束', blocked: '暂时无法播放', restricted: '请点击播放以允许声音' };
    q('.music-status').textContent = hasTracks ? labels[state.status] : fetchState === 'loading' ? '正在读取歌单' : '歌单暂不可用';
    if (oldTrack !== (track?.id || '')) {
      oldTrack = track?.id || '';
      q('.music-track-title').textContent = track?.title || data?.playlist.name || 'はなび';
      q('.music-artist').textContent = track?.artist || 'ouuyokai_ 的歌单'; q('.music-album').textContent = track?.album || '';
      cover.hidden = !track?.cover; if (track?.cover) cover.src = track.cover; else cover.removeAttribute('src');
      if ('mediaSession' in navigator && globalThis.MediaMetadata && track) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album, artwork: track.cover ? [{ src: track.cover }] : [] });
      }
    }
    q('.music-time').textContent = fmtTime(state.time); q('.music-duration').textContent = fmtTime(state.duration);
    const seek = q('.music-seek'); seek.max = String(state.duration || 1); seek.disabled = !track || !state.duration;
    if (document.activeElement !== seek) seek.value = String(state.time);
    seek.setAttribute('aria-valuetext', `${fmtTime(state.time)} / ${fmtTime(state.duration)}`);
    q('.music-volume input').value = String(Math.round(state.volume * 100)); q('.music-volume span').textContent = `${Math.round(state.volume * 100)}%`;
    for (const button of [q('[data-music=play]'), mini.querySelector('.music-play')]) {
      button.innerHTML = icon(playing || busy ? 'pause' : 'play'); button.setAttribute('aria-label', playing || busy ? '暂停' : '播放'); button.disabled = !hasTracks;
    }
    ['prev', 'next', 'shuffle', 'repeat'].forEach(key => { q(`[data-music=${key}]`).disabled = !hasTracks; });
    q('[data-music=shuffle]').setAttribute('aria-pressed', String(state.shuffle));
    q('[data-music=repeat]').setAttribute('aria-pressed', String(state.repeat !== 'off'));
    q('[data-music=repeat]').setAttribute('aria-label', `循环模式：${{ all: '列表循环', one: '单曲循环', off: '不循环' }[state.repeat]}`);
    q('.music-repeat-one').hidden = state.repeat !== 'one';
    q('.music-retry').disabled = fetchState === 'loading';
    q('.music-retry').hidden = hasTracks && state.status !== 'blocked';
    const title = q('.music-notice-title'), note = q('.music-note');
    if (!hasTracks) { title.textContent = fetchState === 'loading' ? '正在读取《はなび》' : '歌单暂时无法读取'; note.textContent = fetchState === 'loading' ? '正在检查已同步的歌曲。' : '网易云暂未返回可用曲目。请稍后重试，或打开原歌单。'; }
    else if (state.status === 'blocked') { title.textContent = '暂时无法继续播放'; note.textContent = '连续加载失败或没有可播放歌曲，已停止重试。可重试或前往网易云。'; }
    else { title.textContent = '一起听听我喜欢的音乐'; note.textContent = state.skipped ? `已跳过 ${state.skipped} 首不可播放歌曲；可能受会员、地区或音源限制。` : '来自网易云公开歌单，部分曲目可能无法播放。'; }
    q('.music-empty').hidden = hasTracks || fetchState === 'loading';
    q('.music-count').textContent = hasTracks ? `${tracks.length} 首已同步` : '等待同步';
    if (renderedTracks !== tracks) {
      renderedTracks = tracks; q('.music-queue').replaceChildren(); oldDead = '';
      tracks.forEach((t, i) => {
        const li = element('li', ''), button = element('button', 'music-song'); button.type = 'button'; button.dataset.index = i;
        const number = element('span', 'music-number', String(i + 1).padStart(2, '0')), info = element('span', 'music-song-info');
        info.append(element('strong', '', t.title), element('small', '', t.artist)); button.append(number, info, element('span', 'music-length', fmtTime(t.duration))); li.append(button); q('.music-queue').append(li);
      });
    }
    const deadKey = `${state.index}:${state.dead.join(',')}`;
    if (oldDead !== deadKey) {
      oldDead = deadKey;
      q('.music-queue').querySelectorAll('button').forEach((button, i) => { button.setAttribute('aria-current', String(i === state.index)); button.querySelector('.music-length').textContent = state.dead.includes(i) ? '不可播放' : fmtTime(tracks[i].duration); });
    }
    setMini(!dialog.open && state.index >= 0);
    mini.querySelector('strong').textContent = track?.title || 'はなび';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  }

  async function load() {
    if (request || destroyed) return;
    fetchState = 'loading'; draw(player.state); request = new AbortController();
    const timeout = setTimeout(() => request?.abort(), 10000);
    try {
      const response = await fetch('./data/desk-music.json', { cache: 'no-cache', signal: request.signal });
      if (!response.ok) throw new Error('Music snapshot unavailable');
      const result = await response.json();
      if (String(result.playlist?.id) !== MUSIC_PLAYLIST_ID) throw new Error('Wrong playlist');
      if (destroyed) return;
      data = result; fetchState = 'ready'; fetched = true; player.load(result.tracks);
      q('.music-list-heading h3').textContent = result.playlist.name || 'はなび';
      const updated = new Date(result.updated || '');
      q('.music-updated').textContent = Number.isFinite(updated.getTime()) ? `歌单同步于 ${updated.toLocaleString('zh-CN', { timeZone: 'Asia/Tokyo' })}（东京时间）` : '';
    } catch (error) { if (!destroyed) { fetchState = 'error'; fetched = false; } }
    finally { clearTimeout(timeout); request = null; if (!destroyed) draw(player.state); }
  }
  panel = panels.bindPanel({ id: 'music', label: 'Kai / MUSIC STATION', dialog, trigger, quad: focusQuad,
    onOpen() { setMini(false); if (!fetched) void load(); else draw(player.state); }, onClose() { setMini(player.state.index >= 0); } });
  trigger.addEventListener('click', panel.open);
  mini.querySelector('.music-mini-open').addEventListener('click', panel.open);
  mini.querySelector('.music-play').addEventListener('click', () => player.toggle());
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    const action = button.dataset.music;
    if (action === 'play') player.toggle();
    if (action === 'prev') player.step(-1);
    if (action === 'next') player.step(1);
    if (action === 'shuffle') player.setShuffle(!player.state.shuffle);
    if (action === 'repeat') player.setRepeat({ all: 'one', one: 'off', off: 'all' }[player.state.repeat]);
    if (button.dataset.index !== undefined) { const index = Number(button.dataset.index); if (index === player.state.index) player.toggle(); else player.play(index); }
  });
  q('.music-retry').addEventListener('click', () => { if (player.state.tracks.length) player.retry(); else void load(); });
  q('.music-seek').addEventListener('input', event => { q('.music-time').textContent = fmtTime(event.target.value); });
  q('.music-seek').addEventListener('change', event => player.seek(event.target.value));
  q('.music-volume input').addEventListener('input', event => { player.setVolume(Number(event.target.value) / 100); try { localStorage.setItem('desk-music-volume', String(player.state.volume)); } catch {} });
  const unsubscribe = player.subscribe(draw); draw(player.state);
  if ('mediaSession' in navigator) {
    const handlers = { play: () => { if (player.state.status !== 'playing') player.toggle(); }, pause: player.pause, previoustrack: () => player.step(-1), nexttrack: () => player.step(1), seekto: event => player.seek(event.seekTime) };
    Object.entries(handlers).forEach(([name, handler]) => { try { navigator.mediaSession.setActionHandler(name, handler); } catch {} });
  }
  return { open: panel.open, destroy() { destroyed = true; request?.abort(); unsubscribe(); player.destroy(); panel.destroy(); setMini(false); dialog.remove(); mini.remove(); trigger.removeEventListener('click', panel.open); } };
}
