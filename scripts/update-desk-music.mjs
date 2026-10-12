// Public metadata only. No accounts/cookies/audio downloads; failed updates leave
// the last verified snapshot intact. Run before publishing when the playlist changes.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cleanTracks, MUSIC_PLAYLIST_ID, MUSIC_PLAYLIST_URL } from '../dist/desk-music-player.js';
export function buildMusicSnapshot(playlist, songs, updated = new Date().toISOString()) {
  if (String(playlist?.id) !== MUSIC_PLAYLIST_ID) throw new Error('Unexpected playlist');
  const byId = new Map(songs.map(song => [String(song.id), song]));
  const ids = playlist.trackIds?.map(t => String(t.id)) || songs.map(s => String(s.id));
  const tracks = cleanTracks(ids.map(id => byId.get(id)).filter(s => s && [0, 8].includes(s.fee) && !s.noCopyrightRcmd).map(s => ({
    id: s.id, title: s.name, artist: (s.ar || s.artists || []).map(a => a.name).join(' / '),
    album: (s.al || s.album)?.name || '', cover: ((s.al || s.album)?.picUrl || '').replace(/^http:/, 'https:'), duration: Math.round((s.dt || s.duration || 0) / 1000),
  })));
  if (!tracks.length) throw new Error('No eligible public tracks returned; previous snapshot retained');
  return { updated, playlist: { id: MUSIC_PLAYLIST_ID, name: playlist.name || 'はなび', creator: playlist.creator?.nickname || 'ouuyokai_', url: MUSIC_PLAYLIST_URL, total: playlist.trackCount ?? ids.length }, tracks, status: 'ready' };
}
export async function updateMusic({ fetcher = fetch, output = new URL('../dist/data/desk-music.json', import.meta.url) } = {}) {
  async function call(path, data) {
    const response = await fetcher(`https://music.163.com/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://music.163.com/', 'User-Agent': 'Mozilla/5.0' }, body: new URLSearchParams(data), signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Music metadata HTTP ${response.status}`);
    const result = await response.json();
    if (result.code !== 200) throw new Error(`Music metadata code ${result.code}`);
    return result;
  }
  const { playlist } = await call('/v6/playlist/detail', { id: MUSIC_PLAYLIST_ID, n: 0, s: 0 });
  const ids = (playlist.trackIds || []).slice(0, 2000), songs = [];
  for (let i = 0; i < ids.length; i += 200) {
    const result = await call('/v3/song/detail', { c: JSON.stringify(ids.slice(i, i + 200).map(t => ({ id: t.id }))) });
    songs.push(...(result.songs || []));
  }
  const snapshot = buildMusicSnapshot(playlist, songs);
  const tmp = new URL(`${output.href}.tmp`);
  await writeFile(tmp, `${JSON.stringify(snapshot, null, 2)}\n`); await rename(tmp, output);
  return snapshot;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  updateMusic().then(data => console.log(`Music: ${data.playlist.name}; ${data.tracks.length} eligible tracks`)).catch(async error => {
    const old = JSON.parse(await readFile(new URL('../dist/data/desk-music.json', import.meta.url), 'utf8'));
    console.error(`Music update failed: ${error.message}. Retained ${old.tracks.length} verified tracks.`); process.exitCode = 1;
  });
}
