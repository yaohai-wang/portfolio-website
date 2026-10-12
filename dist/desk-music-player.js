// One active audio session survives panel/scene changes. Superseded requests cannot
// advance the queue or overwrite the current track's state.
export const MUSIC_PLAYLIST_ID = '6982499922';
export const MUSIC_PLAYLIST_URL = `https://music.163.com/#/playlist?id=${MUSIC_PLAYLIST_ID}`;
export const songUrl = id => `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`;
export const fmtTime = value => {
  const n = Math.max(0, Math.floor(Number(value) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};
export function cleanTracks(tracks) {
  const seen = new Set();
  return (Array.isArray(tracks) ? tracks : []).filter(t => {
    if (!t || !/^\d{1,20}$/.test(String(t.id)) || !t.title?.trim?.() || seen.has(String(t.id))) return false;
    seen.add(String(t.id)); return true;
  }).slice(0, 200).map(t => ({
    id: String(t.id), title: t.title.trim().slice(0, 300), artist: String(t.artist || '').slice(0, 300),
    album: String(t.album || '').slice(0, 300), duration: Number.isFinite(t.duration) ? Math.max(0, t.duration) : 0,
    cover: /^https:\/\/[a-z0-9.-]+\.music\.126\.net\//i.test(t.cover || '') ? t.cover : '',
  }));
}
export function createMusicPlayer({ createAudio = () => new Audio(), timeoutMs = 15000, random = Math.random } = {}) {
  let state = { tracks: [], index: -1, status: 'idle', time: 0, duration: 0, volume: .5, shuffle: false, repeat: 'all', dead: [], skipped: 0 };
  let audio = null, generation = 0, timer, listeners = [], misses = 0, destroyed = false;
  const subscribers = new Set();
  const patch = values => { state = Object.freeze({ ...state, ...values }); subscribers.forEach(fn => fn(state)); };
  const clearTimer = () => { clearTimeout(timer); timer = null; };
  function disposeAudio() {
    generation++; clearTimer(); listeners.forEach(off => off()); listeners = [];
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio = null; }
  }
  function nextIndex(dir = 1, automatic = false) {
    const alive = state.tracks.map((_, i) => i).filter(i => !state.dead.includes(i));
    if (!alive.length) return -1;
    if (automatic && state.repeat === 'one' && alive.includes(state.index)) return state.index;
    const others = alive.filter(i => i !== state.index);
    if (state.shuffle && others.length) return others[Math.min(others.length - 1, Math.floor(random() * others.length))];
    for (let k = 1; k <= state.tracks.length; k++) {
      const raw = state.index + dir * k;
      if (automatic && state.repeat === 'off' && raw >= state.tracks.length) return -1;
      const i = (raw + state.tracks.length) % state.tracks.length;
      if (alive.includes(i)) return i;
    }
    return -1;
  }
  function start(index, automatic = false) {
    if (destroyed || !state.tracks[index]) return;
    if (!automatic) { misses = 0; patch({ dead: state.dead.filter(i => i !== index), skipped: 0 }); }
    disposeAudio();
    const current = createAudio(), token = generation;
    audio = current; current.preload = 'none'; current.volume = state.volume;
    let failed = false;
    const live = () => !destroyed && generation === token && !failed;
    const on = (event, fn) => {
      const callback = () => { if (live()) fn(); };
      current.addEventListener(event, callback);
      listeners.push(() => current.removeEventListener(event, callback));
    };
    const fail = () => {
      if (!live()) return; failed = true; clearTimer(); misses++;
      patch({ dead: [...new Set([...state.dead, index])], skipped: state.skipped + 1 });
      const to = misses >= 5 ? -1 : nextIndex();
      if (to < 0) { disposeAudio(); patch({ status: 'blocked' }); }
      else start(to, true);
    };
    const arm = () => { clearTimer(); timer = setTimeout(fail, timeoutMs); };
    on('playing', () => { clearTimer(); misses = 0; patch({ status: 'playing' }); });
    on('pause', () => { clearTimer(); patch({ status: 'paused' }); });
    on('waiting', () => { if (!current.paused) { patch({ status: 'loading' }); arm(); } });
    on('timeupdate', () => patch({ time: current.currentTime || 0 }));
    on('durationchange', () => { if (Number.isFinite(current.duration) && current.duration > 0) patch({ duration: current.duration }); });
    on('ended', () => {
      clearTimer(); const to = nextIndex(1, true);
      if (to < 0) patch({ status: 'ended' }); else start(to, true);
    });
    on('error', fail);
    current.src = songUrl(state.tracks[index].id);
    patch({ index, status: 'loading', time: 0, duration: state.tracks[index].duration });
    arm();
    Promise.resolve().then(() => { if (live()) return current.play(); }).catch(error => {
      if (!live()) return;
      if (error?.name === 'NotAllowedError') { clearTimer(); patch({ status: 'restricted' }); }
      else if (error?.name !== 'AbortError') fail();
    });
  }
  const api = {
    get state() { return state; },
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
    load(tracks) { disposeAudio(); misses = 0; patch({ tracks: Object.freeze(cleanTracks(tracks)), index: -1, status: 'idle', time: 0, duration: 0, dead: [], skipped: 0 }); },
    play(index = state.index < 0 ? 0 : state.index) { start(index); },
    pause() { if (!audio) return; disposeAudio(); patch({ status: 'paused' }); },
    toggle() {
      if (['playing', 'loading'].includes(state.status)) { api.pause(); return; }
      const at = state.index < 0 ? 0 : state.index, time = state.status === 'paused' ? state.time : 0;
      // Seeking resumes after metadata becomes available; older loads are disposed.
      start(at);
      if (time && audio) {
        const current = audio, token = generation;
        const restore = () => { if (generation === token) { try { current.currentTime = time; } catch {} } };
        current.addEventListener('loadedmetadata', restore, { once: true });
        listeners.push(() => current.removeEventListener('loadedmetadata', restore));
      }
    },
    step(dir) { if (dir < 0 && state.time > 3) api.seek(0); else { const to = nextIndex(dir); if (to >= 0) start(to); } },
    seek(value) { const time = Math.max(0, Math.min(Number(value) || 0, state.duration)); if (audio) { try { audio.currentTime = time; } catch {} } patch({ time }); },
    setVolume(value) { const volume = Math.max(0, Math.min(1, Number(value) || 0)); if (audio) audio.volume = volume; patch({ volume }); },
    setShuffle(value) { patch({ shuffle: Boolean(value) }); },
    setRepeat(value) { if (['all', 'one', 'off'].includes(value)) patch({ repeat: value }); },
    retry() { patch({ dead: [], skipped: 0 }); start(state.index < 0 ? 0 : state.index); },
    destroy() { destroyed = true; disposeAudio(); subscribers.clear(); },
  };
  return api;
}
