// YouTube Music's lyrics: licensed, timed to the song's release. The way in is Singable's
// (search, then the song's lyrics tab as the Android app); what is new here is that the video
// playing has an id YouTube Music knows, so for official videos it says itself whose song it is.
import { official, type Name } from '../../shared/names';
import { ANDROID_MARK, headerRules } from '../headers';
import { isInstrumentalTitle, parseClock } from './match';

type Json = Record<string, any>;
const CLIENTS = {
  android: { clientName: 'ANDROID_MUSIC', clientVersion: '7.21.50', hl: 'en', gl: 'US', osName: 'Android', osVersion: '12' },
  web: { clientName: 'WEB_REMIX', clientVersion: '1.20251103.01.00', hl: 'en', gl: 'US' },
};
async function call(endpoint: string, client: keyof typeof CLIENTS, body: Json): Promise<Json> {
  await headerRules();
  const r = await fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false${client === 'android' ? `&${ANDROID_MARK}` : ''}`, {
    method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context: { client: CLIENTS[client] }, ...body }), signal: AbortSignal.timeout(6_000),
  });
  if (!r.ok) throw new Error(`YouTube Music ${endpoint} ${r.status}`);
  return r.json();
}

function* every(o: unknown, key: string, depth = 0): Generator<any> {
  if (!o || typeof o !== 'object' || depth > 40) return;
  if (key in o) yield (o as Json)[key];
  for (const k in o) yield* every((o as Json)[k], key, depth + 1);
}
const first = (o: unknown, key: string) => every(o, key).next().value;
const text = (x: any): string => (x?.runs ?? []).map((r: any) => r.text ?? '').join('');

export interface Song { id: string; title: string; artist: string; seconds: number | null }

/** Songs in a search's answer: "Title", then "Artists • Album • 4:18". */
export function songsIn(json: unknown): Song[] {
  return [...every(json, 'musicResponsiveListItemRenderer')].flatMap((item) => {
    const [title, about = ''] = (item.flexColumns ?? []).map((c: any) => text(c.musicResponsiveListItemFlexColumnRenderer?.text));
    const id = first(item, 'videoId'), parts = about.split(' \u2022 ');
    return typeof id === 'string' && title ? [{ id, title, artist: parts[0].trim(), seconds: parseClock(parts.at(-1)!.trim()) }] : [];
  });
}

/** Whose song the video is, when its label told YouTube Music. A listener's own upload says nothing we can't read ourselves. */
export function whoseIn(json: unknown, id: string): { name: Name; recording: boolean } | null {
  const row = [...every(json, 'playlistPanelVideoRenderer')].find((v) => v.videoId === id);
  const kind = first(row?.navigationEndpoint, 'musicVideoType');
  if (kind !== 'MUSIC_VIDEO_TYPE_OMV' && kind !== 'MUSIC_VIDEO_TYPE_ATV') return null;
  const title = text(row.title), by = text(row.longBylineText).split(' \u2022 ')[0];
  return title && by ? { name: official(title, by), recording: kind === 'MUSIC_VIDEO_TYPE_ATV' } : null;
}

export interface Timed { lines: { start: number; text: string }[]; from: string }
/** Lines with times; null when it has none, or has the words without times. */
export function timedIn(json: unknown): Timed | null {
  const rows = first(json, 'timedLyricsData');
  if (!Array.isArray(rows) || !rows.length || !rows.every((l) => l.cueRange)) return null;
  const from = String(first(json, 'sourceMessage') ?? '').replace(/^Source:\s*/i, '').trim();
  // A note sign alone is a pause: an empty line says so.
  return { lines: rows.map((l) => ({ start: Number(l.cueRange.startTimeMilliseconds ?? 0) / 1000, text: String(l.lyricLine ?? '').replace(/[\u2669-\u266f]/g, '').trim() })), from };
}
export async function timed(id: string): Promise<Timed | null> {
  const next = await call('next', 'android', { videoId: id });
  const tab = (first(next, 'tabs') ?? []).find((t: any) => /lyrics/i.test(t.tabRenderer?.title ?? ''));
  const browseId = first(tab, 'browseId');
  return typeof browseId === 'string' ? timedIn(await call('browse', 'android', { browseId })) : null;
}

export interface FromYtm { /** What the label calls it. */ name: Name | null; song: Song | null; lyrics: Timed | null }
/** `same`: how surely a song is one of these names, 0 when it isn't. */
export async function ytm(id: string, seconds: number, names: Name[], same: (s: Song, names: Name[]) => number): Promise<FromYtm> {
  const search = (n: Name) => call('search', 'web', { query: `${n.title} ${n.artists[0] ?? ''}`.trim(), params: 'EgWKAQIIAWAB' }).then(songsIn);
  // Both at once: most titles read right, and then the search is already done.
  const guess = names[0] ? search(names[0]) : Promise.resolve([]);
  guess.catch(() => {});
  const whose = await call('next', 'web', { videoId: id }).then((j) => whoseIn(j, id)).catch(() => null);
  const name = whose?.name ?? null, known = name ? [name] : names;
  if (whose?.recording) { const lyrics = await timed(id); if (lyrics) return { name, song: { id, title: name!.title, artist: name!.artists[0], seconds }, lyrics }; }
  const right = (songs: Song[]) => songs.filter((s) => !isInstrumentalTitle(s.title)).map((s) => ({ s, n: same(s, known) })).filter((x) => x.n > 0)
    // The same song on several releases: the one as long as the video.
    .map((x) => ({ s: x.s, n: x.n + (x.s.seconds !== null && Math.abs(x.s.seconds - seconds) <= 1.6 ? 0.05 : 0) })).sort((a, b) => b.n - a.n).map((x) => x.s);
  let songs = right(await guess.catch((e) => { if (!name) throw e; return []; }));
  if (!songs.length) { const again = name ?? names[1]; if (again) songs = right(await search(again)); }
  for (const song of songs.slice(0, 2)) { const lyrics = await timed(song.id); if (lyrics) return { name, song, lyrics }; }
  return { name, song: songs[0] ?? null, lyrics: null };
}
