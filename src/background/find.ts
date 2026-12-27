// Finds a song's lyrics, timed to the video playing: YouTube Music's, then Unison's, then LRCLIB's, then NetEase's.
import type { Line, Word } from '../stage/types';
import type { Answer, Caption, Credit, Found, VideoInfo } from '../shared/video';
import type { TrackMeta } from '../shared/types';
import { mayBeSong, readTitle, type Name, type Named } from '../shared/names';
import { sameWords, type Marks } from '../shared/refused';
import { fitToCaptions, median, sungCaptions } from '../shared/fit';
import { alignWords } from '../shared/wordAlign';
import { expectedScript, songScript } from '../shared/scripts';
import { artistAcross, titleAcross } from './lyrics/match';
import { parseLrc } from './lyrics/lrc';
import { isLink, linesOf } from './lyrics/unison';
import { timed, ytm, type Timed } from './lyrics/ytm';
import { netease } from './lyrics/netease';
import { placed, type Align } from '../shared/align';
import { lateBy, lineUp } from './lineups';
import { cutsIn, songIn, type Cut } from '../shared/marked';
import { romanizeLinesDetailed } from './text/romanize';
import { japaneseAnalyzer } from './text/japanese';

interface Copy { title: string; artist: string; seconds: number | null; lines: { start: number; end?: number; text: string; words: Word[] | null }[]; credit: Credit | null; exactVideo: boolean; score: number; /** YouTube Music's id for it. */ id?: string }

/** Asked once more when the site is busy or the connection drops; 404 is an answer, not a failure. */
const get = async (url: string, headers?: Record<string, string>): Promise<any | null> => {
  for (let go = 0; ; go++) {
    try {
      const r = await fetch(url, { credentials: 'omit', headers, signal: AbortSignal.timeout(9_000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.json();
      if (go || (r.status !== 429 && r.status < 500)) throw new Error(`${new URL(url).host} ${r.status}`);
    } catch (e) { if (go) throw e; }
    await new Promise((r) => setTimeout(r, 900));
  }
};

const UNISON = 'https://unison.betterlyrics.org';
function fromUnison(e: any, exactVideo: boolean): Copy | null {
  if (!e?.lyrics) return null;
  const read = linesOf(e);
  if (!read.synced) return null;
  const lines = read.lines.map((l, i) => {
    const words = read.words?.[i]?.map((w) => ({ text: w.text, start: w.startMs / 1000, end: w.endMs / 1000 })) ?? [];
    return { start: l.startMs / 1000, text: l.text, words: words.length ? words : null, ...(words.length ? { end: words[words.length - 1].end } : {}) };
  }).filter((l) => l.text && !isLink(l.text));
  const key = e.submitter?.keyId;
  return { title: e.song ?? '', artist: e.artist ?? '', seconds: read.durationMs ? read.durationMs / 1000 : null, lines, exactVideo, score: 0, credit: { name: 'Unison', url: e.videoId ? `${UNISON}/song/${encodeURIComponent(e.videoId)}` : UNISON, ...(e.submitter?.displayName ? { by: e.submitter.displayName } : {}), ...(key ? { byUrl: `${UNISON}/curator/${encodeURIComponent(key)}` } : {}) } };
}
const unisonByVideo = async (id: string) => { const r = await get(`${UNISON}/lyrics?v=${encodeURIComponent(id)}`); return r?.success && r.data?.videoId === id ? fromUnison(r.data, true) : null; };
const unisonByName = async (n: Name) => { const r = await get(`${UNISON}/lyrics?${new URLSearchParams({ song: n.title, artist: n.artists[0] ?? '' })}`); return r?.success ? fromUnison(r.data, false) : null; };

const LRCLIB = 'https://lrclib.net';
/** LRCLIB asks programs to say which they are: name and version. */
const client = () => { const m = typeof chrome !== 'undefined' ? chrome.runtime?.getManifest?.() : undefined; return m ? `${m.short_name} v${m.version}` : 'lyric video tests'; };
async function lrclib(q: Record<string, string>): Promise<Copy[]> {
  const r = await get(`${LRCLIB}/api/search?${new URLSearchParams(q)}`, { 'Lrclib-Client': client() });
  return (Array.isArray(r) ? r : []).filter((x) => x.syncedLyrics).map((x) => ({ title: x.trackName ?? '', artist: x.artistName ?? '', seconds: x.duration ?? null, exactVideo: false, score: 0, credit: { name: 'LRCLIB', url: LRCLIB }, lines: parseLrc(x.syncedLyrics).map((l) => ({ start: l.startMs / 1000, text: l.text, words: null })) }));
}

/** Is this copy the song the title names? 0: no. */
export function sameSong(c: { title: string; artist: string }, names: Name[]): number {
  let best = 0;
  for (const n of names) {
    const t = titleAcross(n.title, c.title), a = artistAcross(n.artists, c.artist);
    if ((t >= 0.8 && a >= 0.5) || (t >= 0.95 && a >= 0.3)) best = Math.max(best, t * 0.6 + a * 0.4);
  }
  return best;
}

/** Lines ready for the stage: gaps closed, ends known, repeats counted. */
export function finish(raw: Copy['lines'], seconds: number): Line[] {
  const sorted = raw.filter((l) => l.start < seconds + 0.5).sort((a, b) => a.start - b.start);
  // Two lines at once, whatever put them there, would only flash by one after the other: nobody sings this much this fast.
  const lines = sorted.filter((l, i) => { const next = sorted[i + 1]; return !next?.text || l.text.length <= 10 || next.start - l.start >= 0.45; });
  const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const count = new Map<string, number>();
  for (const l of lines) if (l.text) count.set(key(l.text), (count.get(key(l.text)) ?? 0) + 1);
  const out: Line[] = [];
  lines.forEach((l, i) => {
    const text = l.text.replace(/[\u2669-\u266f]/g, '').trim();
    if (!key(text)) return;
    // An empty line in the copy says when the singing stops.
    const next = lines[i + 1]?.start ?? seconds;
    const dense = /[\u3040-\u9fff\uac00-\ud7af]/.test(text) ? 0.32 : 0.115;
    const guess = l.start + Math.max(1.6, text.length * dense + 0.9);
    out.push({ start: l.start, end: Math.max(l.start + 0.4, Math.min(l.end ?? guess, next)), text, words: l.words, repeats: count.get(key(text)) ?? 1 });
  });
  return out;
}

/** Several copies of one length: the timing most of them share. */
function agreed(copies: Copy[]): Copy {
  const first = (c: Copy) => { const s = c.lines.filter((l) => l.text).map((l) => l.start); return [s[0] ?? 0, s[Math.floor(s.length / 2)] ?? 0]; };
  let best = copies[0], votes = -1;
  for (const c of copies) {
    const [a, m] = first(c);
    const v = copies.filter((o) => { const [x, y] = first(o); return Math.abs(x - a) < 0.6 && Math.abs(y - m) < 6; }).length + c.score * 0.5 + (c.lines.some((l) => l.words) ? 3 : 0) + Math.min(0.4, c.lines.length / 200);
    if (v > votes) { votes = v; best = c; }
  }
  return best;
}

/** Who sings it, for the title card. Some copies have half a web page there: symbols, the title over again, the year. */
export function singer(artist: string, title: string): string {
  if (!/[\u00b7\u2022|"]|,\s*,/.test(artist)) return artist;
  const parts = [...new Set(artist.split(/[\u00b7\u2022|,;]/).map((p) => p.trim()).filter((p) => /\p{L}/u.test(p)))];
  const names = parts.filter((p) => !p.toLowerCase().includes(title.toLowerCase()) && !/["()]/.test(p));
  return (names.length ? names : parts).slice(0, 4).join(', ') || artist;
}

/**
 * Filed under this length, but timed to a recording of another: line for line the same times stand under a
 * shorter length, and more often. Somebody saved the album's lyrics while a film cut played, with a scene before
 * the song. A video shorter than the album has mostly lost its ending, and the times hold: unless they run past its end.
 */
export function misfiled(c: Pick<Copy, 'seconds' | 'lines'>, copies: Pick<Copy, 'seconds' | 'lines'>[]): boolean {
  const times = (x: Pick<Copy, 'lines'>) => x.lines.filter((l) => l.text).map((l) => l.start), mine = times(c);
  if (c.seconds === null) return false;
  if (mine.length && mine[mine.length - 1] > c.seconds) return true;
  let here = 0, elsewhere = 0;
  for (const o of copies) {
    if (o.seconds === null) continue;
    const t = times(o);
    if (t.length !== mine.length || !t.every((s, i) => Math.abs(s - mine[i]) < 0.05)) continue;
    if (c.seconds - o.seconds > TAIL) elsewhere++; else if (o.seconds - c.seconds <= TAIL) here++;
  }
  return elsewhere > here;
}

const wordy = (c: Copy) => c.lines.filter((l) => l.text).length >= 4;

interface Fitted { copy: Copy; lines: Copy['lines']; fit: Found['fit'] }
/**
 * A lyric video is the recording from its first second, with a few seconds more or less at its end: seven
 * were measured against their recordings, 3 to 6 s apart in length; six began within 0.4 s of them, and the seventh
 * (0.8 s) was too repetitive to be sure of. A film's
 * cut of a song is not: those began anywhere from 0.6 s to 4 s later, and only captions can place them.
 */
const TAIL = 6;
/** `loose`: nobody has a copy that surely fits; one that very likely does will do. */
export function choose(copies: Copy[], info: VideoInfo, named: Named, captions: Caption[] | null, loose = false): Fitted | 'captions' | null {
  const same = copies.filter(wordy).map((c) => ({ ...c, score: c.exactVideo ? 2 : sameSong(c, named.names) })).filter((c) => c.score > 0);
  if (!same.length) return null;
  const exact = same.find((c) => c.exactVideo);
  if (exact) return { copy: exact, lines: exact.lines, fit: 'video' };
  // A copy in the song's own letters before one spelled out in ours.
  const own = same.filter((c) => songScript(c.lines.map((l) => l.text)) !== 'Latn');
  const pool = own.length ? own : same;
  // Those of about this length, where their length can be believed.
  const within = (s: number, from = pool) => from.filter((c) => c.seconds !== null && Math.abs(c.seconds - info.seconds) <= s && !misfiled(c, same));
  // A remix or an acoustic version is a release of its own: a copy that says it is one too, and is as long, is of it.
  const kind = (c: Copy) => !named.altered || named.kinds.some((k) => k.test(c.title));
  if (pool.some(kind)) {
    const near = within(1.6).filter(kind);
    if (near.length) { const c = agreed(near); return { copy: c, lines: c.lines, fit: 'length' }; }
    // A copy a little longer or shorter, an album's fade: only where nobody has one that fits.
    if (named.audio) { const c2 = within(3).filter(kind); if (c2.length) { const c = agreed(c2); return { copy: c, lines: c.lines, fit: 'length' }; } }
  }
  if (loose) {
    if (!named.lyric || named.altered || (captions && sungCaptions(captions).length >= 8)) return null;
    const c = within(TAIL);
    return c.length ? { copy: agreed(c), lines: agreed(c).lines, fit: 'length' } : null;
  }
  // None in its own letters fits: one of the right length that is spelled out in ours.
  const spelt = (): Fitted | null => { const c = named.altered ? [] : within(1.6, same); return c.length ? { copy: agreed(c), lines: agreed(c).lines, fit: 'length' } : null; };
  if (!captions) return info.captions.length ? 'captions' : spelt();
  const tries = [...pool].sort((a, b) => b.score - a.score).slice(0, 6);
  let best: { copy: Copy; lines: Copy['lines']; spread: number } | null = null;
  for (const c of tries) {
    const sung = c.lines.filter((l) => l.text);
    const shift = fitToCaptions(sung, captions);
    if (!shift) continue;
    const known = shift.filter((d) => d !== null), spread = Math.max(...known) - Math.min(...known);
    if (!best || spread < best.spread) best = { copy: c, spread, lines: moved(sung, shift) };
  }
  return best ? { copy: best.copy, lines: best.lines, fit: 'captions' } : spelt();
}

/** The song's lyrics where nobody can say how the video lines up with them: the recording most copies agree on. */
export function another(copies: Copy[], named: Named): Copy | null {
  // Another performance runs at its own pace: no one shift fits it.
  if (named.altered) return null;
  const all = copies.filter(wordy).map((c) => ({ ...c, score: sameSong(c, named.names) })).filter((c) => c.score > 0 && !c.exactVideo), same = all.filter((c) => !misfiled(c, all));
  const near = (c: Copy) => same.filter((o) => o.seconds !== null && c.seconds !== null && Math.abs(o.seconds - c.seconds) <= 1.6);
  const most = same.reduce<Copy[]>((a, c) => { const b = near(c); return b.length > a.length ? b : a; }, same.slice(0, 1));
  return most.length ? agreed(most) : null;
}

/** Spelled out in our letters, and YouTube Music has the same lines at the same times in the song's own: those. */
export function inItsLetters(got: Fitted, music: Copy[], named: Named): Fitted {
  const sung = (ls: Copy['lines']) => ls.filter((l) => l.text), latin = (ls: Copy['lines']) => songScript(ls.map((l) => l.text)) === 'Latn', mine = sung(got.lines);
  if (got.fit !== 'length' || !latin(mine)) return got;
  const c = music.find((c) => { const o = sung(c.lines); return !latin(o) && o.length === mine.length && sameSong(c, named.names) > 0 && median(o.map((l, i) => Math.abs(l.start - mine[i].start))) < 0.6; });
  return c ? { ...got, copy: c, lines: c.lines } : got;
}

/** Another copy knows when each word is sung: its times, laid on these lines. The words shown stay the ones they were. */
export function withWords(got: Fitted, copies: Copy[], named: Named): Fitted {
  if (got.lines.some((l) => l.words)) return got;
  const base = got.lines.filter((l) => l.text), ms = (s: number) => Math.round(s * 1000);
  for (const c of copies) {
    if (!c.lines.some((l) => l.words) || !(c.exactVideo || sameSong(c, named.names))) continue;
    const sung = c.lines.filter((l) => l.text), shift = fitToCaptions(sung, base.map((l) => ({ start: l.start, end: l.start, text: l.text })), true);
    const near = shift ? moved(sung, shift) : sung;
    const { words } = alignWords(base.map((l) => ({ startMs: ms(l.start), text: l.text })), { lines: near.map((l) => ({ startMs: ms(l.start), text: l.text })), words: near.map((l) => (l.words ?? []).map((w) => ({ startMs: ms(w.start), endMs: ms(w.end), text: w.text }))) });
    if (!words.some(Boolean)) continue;
    const timed = new Map(base.map((l, i) => [l, words[i]]));
    return { ...got, lines: got.lines.map((l) => { const w = timed.get(l); return w?.length ? { ...l, end: w[w.length - 1].endMs / 1000, words: w.map((x) => ({ text: x.text, start: x.startMs / 1000, end: x.endMs / 1000 })) } : l; }) };
  }
  return got;
}
const moved = (lines: Copy['lines'], shift: (number | null)[]): Copy['lines'] => lines.flatMap((l, i) => { const by = shift[i]; return by === null ? [] : [{ ...l, start: l.start + by, ...(l.end ? { end: l.end + by } : {}), words: l.words?.map((w) => ({ ...w, start: w.start + by, end: w.end + by })) ?? null }]; });

/** Words English can't do without, and songs spelled out in our letters from Hindi, Tamil or Korean hardly have. */
const ENGLISH = /^(?:the|you|your|my|and|of|are|this|that|with|for|will|we|don't|won't|i'm|i|it's|what|from|when)$/;
/** English all through, in a song that isn't: a translation, whatever the captions are labelled. */
export function translated(texts: string[], /** The captions' own label. */ lang: string, /** Copies of the song, as it is sung. */ copies: { lines: { text: string }[] }[]): boolean {
  if (songScript(texts) !== 'Latn') return false;
  const words = texts.join(' ').toLowerCase().replace(/\u2019/g, "'").split(/[^\p{L}']+/u).filter(Boolean);
  if (words.length < 20 || words.filter((w) => ENGLISH.test(w)).length < words.length * 0.12) return false;
  return !!lang && !/^en\b/i.test(lang) || copies.some((c) => songScript(c.lines.map((l) => l.text)) !== 'Latn');
}

/** Lyrics that the video's makers wrote as its captions, in the language it is sung in. */
export function captionsAsLyrics(captions: Caption[], info: VideoInfo): Copy['lines'] | null {
  const caps = sungCaptions(captions);
  if (caps.length < 10) return null;
  // Speech runs without breaks and in long lines; so does a caption of everything said.
  const long = caps.filter((c) => c.text.length > 90).length;
  if (long > caps.length * 0.15 || caps.length / (info.seconds / 60) > 40) return null;
  return caps.map((c) => ({ start: c.start, end: c.end, text: c.text.replace(/\s*\n\s*/g, ' '), words: null }));
}

const fromMusic = (song: { id: string; title: string; artist: string; seconds: number | null }, t: Timed): Copy => ({ id: song.id, title: song.title, artist: song.artist, seconds: song.seconds, exactVideo: false, score: 0, credit: { name: t.from ? `${t.from} via YouTube Music` : 'YouTube Music', url: `https://music.youtube.com/watch?v=${song.id}` }, lines: t.lines.map((l) => ({ ...l, words: null })) });

interface Gathered { ytm: Copy[]; unison: Copy[]; /** Names the song goes by, its label's first. */ names: Name[]; /** How long YouTube Music's release of it is, lyrics or none. */ release: number | null; missed: number }
/** Once YouTube Music has the song, Unison gets this much longer, ms: it may know when each word is sung. */
export const PATIENCE = 1200;
/** While neither has it, or only Unison: the one still to answer gets this much longer. A site that hangs must not keep the song waiting. */
export const LONGER = 3500;
const LIMIT = 9_000;
const memory = new Map<string, Promise<any>>();
function once<T extends { missed: number }>(key: string, fresh: boolean, job: () => Promise<T>): Promise<T> {
  if (fresh) memory.delete(key);
  const kept = memory.get(key);
  if (kept) return kept;
  // Somebody did not answer: what there is will do for now, and is not kept.
  const p = job().then((g) => { if (g.missed) memory.delete(key); return g; });
  memory.set(key, p);
  if (memory.size > 80) memory.delete(memory.keys().next().value!);
  return p;
}

/** YouTube Music and Unison, asked at once. */
const gather = (info: VideoInfo, named: Named, fresh = false) => once(info.id, fresh, async (): Promise<Gathered> => {
  let missed = 0;
  const quiet = <T>(p: Promise<T>) => p.catch(() => { missed++; return null; });
  const music = quiet(ytm(info.id, info.seconds, named.names, sameSong));
  const asked = [quiet(unisonByVideo(info.id)), ...named.names.slice(0, 2).map((n) => quiet(unisonByName(n)))];
  let m: Awaited<typeof music> | undefined;
  const got: (Copy | null | undefined)[] = asked.map(() => undefined);
  await new Promise<void>((done) => {
    let left = asked.length + 1, waiting = false;
    const wait = (ms: number) => { if (!waiting) { waiting = true; setTimeout(done, ms); } };
    setTimeout(done, LIMIT);
    void music.then((r) => { m = r; if (!--left) done(); else if (r?.lyrics) setTimeout(done, PATIENCE); else wait(LONGER); });
    asked.forEach((p, i) => void p.then((r) => { got[i] = r; if (!--left) done(); else if (r && wordy(r) && (r.exactVideo || sameSong(r, named.names))) wait(LONGER); }));
  });
  missed += [m, ...got].filter((r) => r === undefined).length;
  const names = m?.name ? [m.name, ...named.names] : named.names;
  // The label's name for it may be the one Unison knows.
  if (m?.name && !m.lyrics && !got.some((c) => c)) got.push(await quiet(unisonByName(m.name)));
  const song = m?.song, lyrics = m?.lyrics;
  return {
    names, missed, release: song?.seconds ?? null, unison: got.filter((c): c is Copy => !!c),
    ytm: song && lyrics ? [fromMusic(song, lyrics)] : [],
  };
});

/** LRCLIB: asked only when neither of the others will do. */
const lastly = (info: VideoInfo, names: Name[], fresh = false) => once(`${info.id} lrclib`, fresh, async () => {
  let missed = 0;
  const quiet = <T>(p: Promise<T>) => p.catch(() => { missed++; return null; });
  let copies = (await Promise.all(names.slice(0, 4).map((n) => quiet(lrclib({ track_name: n.title, ...(n.artists[0] ? { artist_name: n.artists[0] } : {}) }))))).flat().filter((c): c is Copy => !!c);
  if (!copies.some((c) => sameSong(c, names))) {
    // Singers under other spellings, soundtracks filed under the film: by the title alone, then by all of it.
    const more = await Promise.all([...names.slice(0, 2).map((n) => quiet(lrclib({ track_name: n.title }))), quiet(lrclib({ q: `${names[0]?.title ?? ''} ${names[0]?.artists[0] ?? ''}`.trim() }))]);
    copies = copies.concat(more.flat().filter((c): c is Copy => !!c));
  }
  return { copies, missed };
});

/** NetEase: the last asked, by the song's name and one length. Its server is told no more than that. */
const atLast = (info: VideoInfo, name: Name, seconds: number, fresh = false) => once(`${info.id} netease ${Math.round(seconds)}`, fresh, async () => {
  try { return { copies: (await netease(name.title, name.artists[0] ?? '', seconds)).map((c): Copy => ({ ...c, lines: c.lines.map((l) => ({ ...l, words: null })), exactVideo: false, score: 0, credit: { name: 'NetEase Cloud Music', url: 'https://music.163.com' } })), missed: 0 }; }
  catch { return { copies: [] as Copy[], missed: 1 }; }
});
/** Lengths this close bring the same songs back from NetEase. */
const ALIKE = 3;

const SPONSOR = 'https://sponsor.ajay.app';
/** Asked by the first five letters of the id's hash, which many videos share: the site isn't told which one it is. */
const cutsOf = (info: VideoInfo, fresh = false) => once(`${info.id} cuts`, fresh, async (): Promise<{ cuts: Cut[]; missed: number }> => {
  try {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(info.id)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    return { cuts: cutsIn(await get(`${SPONSOR}/api/skipSegments/${hash.slice(0, 5)}?category=music_offtopic`), info.id, info.seconds), missed: 0 };
  } catch { return { cuts: [], missed: 1 }; }
});
/**
 * Copies of the song as long as what is left of the video without the marked parts, laid where the song plays.
 * The marks are cut close at a start and early in a fade: what is left runs up to FADE s short, hardly ever long.
 * A copy nearer to the whole video's length was made of the whole: the quiet start somebody marked is on the record.
 */
const FADE = 6, OVER = 1.6, SCENE = 3;
export function around(copies: Copy[], info: VideoInfo, named: Named, cuts: Cut[]): Fitted | null {
  const left = songIn(cuts, info.seconds), seconds = left.reduce((s, x) => s + x.length, 0);
  if (!cuts.length || !left.length) return null;
  const same = copies.filter((c) => wordy(c) && (!named.altered || named.kinds.some((k) => k.test(c.title)))).map((c) => ({ ...c, score: sameSong(c, named.names) })).filter((c) => c.score > 0 && !c.exactVideo && c.seconds !== null);
  const own = same.filter((c) => songScript(c.lines.map((l) => l.text)) !== 'Latn'), fits = (from: Copy[], short: number) => from.filter((c) => c.seconds! - seconds <= short && seconds - c.seconds! <= OVER && Math.abs(c.seconds! - seconds) < Math.abs(c.seconds! - info.seconds) && !misfiled(c, same));
  const near = [own, same].flatMap((from) => [fits(from, OVER), fits(from, FADE)]).find((f) => f.length);
  if (!near) return null;
  const copy = agreed(near), lines = placed(copy.lines, left);
  return lines.filter((l) => l.text).length >= 4 ? { copy, lines, fit: 'marked' } : null;
}

/** The lyrics of the release the video was made from, laid on the video where it plays it. */
async function aligned(info: VideoInfo, named: Named, asked: Gathered, align: Align, allowed: (cs: Copy[]) => Copy[], fresh = false): Promise<{ got: Fitted | null; missed: number }> {
  let missed = 0;
  const lay = (c: Copy): Fitted | null => { const lines = placed(c.lines, align.stretches); return lines.filter((l) => l.text).length >= 4 ? { copy: c, lines, fit: 'aligned' } : null; };
  let music = asked.ytm.filter((c) => c.id === align.song);
  if (!music.length) {
    const own = await once(`${info.id} ${align.song}`, fresh, async () => { let missed = 0; const t = await timed(align.song).catch(() => { missed++; return null; }); return { t, missed }; });
    missed += own.missed;
    if (own.t) music = [fromMusic({ id: align.song, title: named.names[0].title, artist: named.names[0].artists.join(', '), seconds: align.seconds }, own.t)];
  }
  for (const c of allowed(music)) { const got = wordy(c) ? lay(c) : null; if (got) return { got, missed }; }
  if (align.seconds === null) return { got: null, missed };
  // Copies timed to a recording as long as that release.
  const release = { ...info, seconds: align.seconds, captions: [] };
  const from = (cs: Copy[]) => { const c = choose(allowed(cs).filter((x) => !x.exactVideo), release, { ...named, altered: false }, null); return c && c !== 'captions' ? lay(c.copy) : null; };
  const unison = from(asked.unison);
  if (unison) return { got: unison, missed };
  // Timed to this very video already.
  if (allowed(asked.unison).some((c) => c.exactVideo && wordy(c))) return { got: null, missed };
  const more = await lastly(info, named.names, fresh);
  return { got: from(more.copies), missed: missed + more.missed };
}

/** The song's name for the title card: as the video writes it, by the reading nearest to the copy's. */
function called(title: string, names: Name[]): string {
  const near = names.map((n) => ({ t: n.title, by: titleAcross(n.title, title) - Math.abs(n.title.length - title.length) / 1000 })).filter((n) => n.by > 0.7).sort((a, b) => b.by - a.by)[0];
  return near?.t ?? title;
}

export async function find(info: VideoInfo, captions: { own: Caption[] | null; auto: boolean; sung: boolean; lang: string; /** The player wouldn't give them: a copy that needed them may still fit. */ unread?: boolean } | null, how: { refused?: Marks[]; fresh?: boolean; /** The listener says it is a song. */ sure?: boolean; /** How the video lines up with its release; 'ask': it can be asked. */ align?: Align | 'ask' | null; /** Without the line-ups carried along: how the rest of the videos fare. */ bare?: boolean } = {}): Promise<Answer> {
  // One of the most watched: known already, whoever listens, and known to be a song.
  const carried = how.bare || (how.align && how.align !== 'ask') ? null : lineUp(info.id, info.seconds);
  if (carried) how = { ...how, align: carried, sure: true };
  const read = readTitle(info.title, info.author);
  if (!how.sure && !mayBeSong(info, read)) return { none: 'not a song' };
  const asking = gather(info, read, how.fresh);
  // Asked while the sites are answering. A recording is its own release.
  if (how.align === 'ask' && !read.audio) { asking.catch(() => {}); return { needsAlign: true }; }
  // Not worth holding the song up for.
  const marks = how.align && how.align !== 'ask' ? Promise.resolve({ cuts: [], missed: 0 }) : Promise.race([cutsOf(info, how.fresh), new Promise<{ cuts: Cut[]; missed: number }>((done) => setTimeout(done, PATIENCE - 100, { cuts: [], missed: 1 }))]);
  const asked = await asking, { names } = asked, named = { ...read, names };
  let missed = asked.missed;
  const refused = (lines: { text: string }[]) => !!how.refused?.some((m) => sameWords(m, lines));
  const allowed = (cs: Copy[]) => cs.filter((c) => !refused(c.lines));
  const heard = captions?.own ?? null;
  // Sung in Tamil, spelled out in our letters: only when nobody has it in Tamil.
  const letters = expectedScript(info.captions.filter((c) => c.auto).map((c) => c.lang));
  const spelled = (c: { lines: Copy['lines'] }) => !!letters && songScript(c.lines.map((l) => l.text)) === 'Latn';
  let copies = [...allowed(asked.ytm), ...allowed(asked.unison)];
  let got: Fitted | null = null, latin: Fitted | null = null, lastCopies: Copy[] = [];
  if (how.align && how.align !== 'ask') { const a = await aligned(info, named, asked, how.align, allowed, how.fresh); got = a.got; missed += a.missed; }
  // A scene before the song, or in it: a copy as long as the video is often the album's, filed under the video's length.
  const { cuts } = got ? { cuts: [] } : await marks, 
    // A second or two marked at the start is mostly a silence that the recording begins with too.
    moves = cuts.some((c) => c.to - c.from > SCENE && c.to < info.seconds - 15);
  const theirs = !got && allowed(asked.unison).some((c) => c.exactVideo && wordy(c));
  if (!got && moves && !theirs) {
    const near = around(allowed(asked.ytm), info, named, cuts) ?? around(allowed(asked.unison), info, named, cuts);
    if (near && !spelled(near)) got = near;
    else {
      const more = await lastly(info, names, how.fresh);
      missed += more.missed; lastCopies = allowed(more.copies);
      got = around([...lastCopies, ...allowed(asked.ytm), ...allowed(asked.unison)], info, named, cuts) ?? near;
    }
  }
  if (!got) for (const from of [asked.ytm, asked.unison]) {
    const c = choose(allowed(from), info, named, heard);
    if (c === 'captions') return { needsCaptions: true };
    if (c && spelled(c)) latin ??= c; else if (c) { got = c; break; }
  }
  if (!got) {
    const more = await lastly(info, names, how.fresh);
    missed += more.missed; lastCopies = allowed(more.copies); copies = copies.concat(lastCopies);
    const c = choose(allowed(more.copies), info, named, heard);
    if (c === 'captions') { if (!latin) return { needsCaptions: true }; got = latin; } else got = c && !(latin && spelled(c)) ? c : latin;
    got ??= around(copies, info, named, cuts);
    for (const from of [asked.ytm, asked.unison, more.copies]) if (!got) { const near = choose(allowed(from), info, named, heard, true); if (near && near !== 'captions') got = near; }
  }
  if (got) {
    got = withWords(inItsLetters(got, allowed(asked.ytm), named), copies, named);
    // A copy of the right length can still be timed to another cut: the captions have the last word.
    if ((got.fit === 'length' || got.fit === 'marked') && captions?.own?.length) {
      const sung = got.lines.filter((l) => l.text), shift = fitToCaptions(sung, captions.own, true);
      if (shift && median(shift.filter((d) => d !== null).map(Math.abs)) > 0.45) got = { ...got, lines: moved(sung, shift), fit: 'captions' };
    }
  }
  if (!got) {
    // Nobody has it. The video's own captions, when people wrote them.
    const mine = info.captions.some((c) => !c.auto);
    if (mine && !captions) return { needsCaptions: true };
    if (captions?.own && captions.sung && !captions.auto && (named.songlike || info.category === 'Music')) {
      const lines = captionsAsLyrics(captions.own, info);
      if (lines && !refused(lines) && !translated(lines.map((l) => l.text), captions.lang, copies.filter((c) => sameSong(c, names)))) return { found: await dress({ title: named.names[0].title, artist: named.names[0].artists[0] ?? info.author, lines: finish(lines, info.seconds), fit: 'captions-text', credit: null }, captions.lang) };
    }
    // By how long the song is in this video, then by how long its release is: that one the captions or the listener can place.
    const lay = how.align && how.align !== 'ask' ? how.align : null, left = songIn(cuts, info.seconds).reduce((s, x) => s + x.length, 0);
    const lengths = [lay ? lay.seconds : left, lay ? null : info.seconds, asked.release].filter((s): s is number => !!s).filter((s, i, all) => !all.slice(0, i).some((o) => Math.abs(o - s) <= ALIKE)).slice(0, 2);
    const netease: Copy[] = [];
    for (const seconds of lengths) {
      const more = await atLast(info, names[0], seconds, how.fresh), theirs = allowed(more.copies);
      missed += more.missed; netease.push(...theirs); copies = copies.concat(theirs);
      const fits = (): Fitted | null => {
        if (lay) { const c = choose(theirs, { ...info, seconds, captions: [] }, { ...named, altered: false }, null); const lines = c && c !== 'captions' ? placed(c.copy.lines, lay.stretches) : []; return c && c !== 'captions' && lines.filter((l) => l.text).length >= 4 ? { copy: c.copy, lines, fit: 'aligned' } : null; }
        const c = around(theirs, info, named, cuts) ?? choose(theirs, info, named, heard) ?? choose(theirs, info, named, heard, true);
        return c === 'captions' ? null : c;
      };
      const c = fits();
      if (c && !spelled(c)) { got = withWords(c, copies, named); break; }
    }
    lastCopies = lastCopies.concat(netease);
  }
  if (!got) {
    const from = [allowed(asked.ytm), allowed(asked.unison), lastCopies];
    const near = from.map((cs) => another(cs.filter((c) => !spelled(c)), named)).find(Boolean) ?? from.map((cs) => another(cs, named)).find(Boolean);
    let offer: Found | null = null;
    if (near) {
      const { lines } = withWords({ copy: near, lines: near.lines, fit: 'hand' }, copies, named), ready = finish(lines, near.seconds ?? (lines[lines.length - 1]?.start ?? 0) + 8), title = called(near.title, names);
      if (ready.length >= 4) offer = await dress({ title, artist: singer(near.artist, title), lines: ready, fit: 'hand', credit: near.credit }, null);
    }
    return { none: copies.length ? 'no copy fits this video' : 'no lyrics found', ...(offer ? { offer } : {}), ...(missed || captions?.unread ? { unsure: true } : {}) };
  }
  const late = how.bare ? 0 : lateBy(info.id, got.lines);
  if (late) got = { ...got, lines: moved(got.lines, got.lines.map(() => late)) };
  const lines = finish(got.lines, info.seconds);
  if (lines.length < 4) return { none: 'too few lines' };
  const title = called(got.copy.title, named.names);
  return { found: await dress({ title, artist: singer(got.copy.artist, title), lines, fit: got.fit, credit: got.copy.credit }, null), ...(missed ? { unsure: true } : {}) };
}

/** Adds how each line is read. */
async function dress(f: Found, lang: string | null): Promise<Found> {
  const texts = f.lines.map((l) => l.text);
  const script = songScript(texts, lang);
  if (!texts.some((t) => /[^\u0000-\u024f\u2000-\u206f]/.test(t))) return f;
  try {
    // Without its dictionary Japanese would be read as if it were Chinese: better not read at all.
    if (script === 'Jpan') await japaneseAnalyzer();
    const { lines } = await romanizeLinesDetailed(texts, script, { google: async () => null, language: lang });
    return { ...f, lines: f.lines.map((l, i) => ({ ...l, romanized: lines[i] })) };
  } catch { return f; }
}
export type { TrackMeta };
