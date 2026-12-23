// Finds a song's lyrics, timed to the video playing.
import type { Line, Word } from '../stage/types';
import type { Answer, Caption, Credit, Found, VideoInfo } from '../shared/video';
import type { TrackMeta } from '../shared/types';
import { mayBeSong, readTitle, type Name, type Named } from '../shared/names';
import { sameWords, type Marks } from '../shared/refused';
import { fitToCaptions, median, sungCaptions } from '../shared/fit';
import { songScript } from '../shared/scripts';
import { artistAcross, titleAcross } from './lyrics/match';
import { parseLrc } from './lyrics/lrc';
import { isLink, linesOf } from './lyrics/unison';
import { romanizeLinesDetailed } from './text/romanize';
import { japaneseAnalyzer } from './text/japanese';

interface Copy { title: string; artist: string; seconds: number | null; lines: { start: number; end?: number; text: string; words: Word[] | null }[]; credit: Credit | null; exactVideo: boolean; score: number }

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
async function lrclib(q: Record<string, string>): Promise<Copy[]> {
  const r = await get(`${LRCLIB}/api/search?${new URLSearchParams(q)}`, { 'Lrclib-Client': 'youtube-lyric-video' });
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
  const lines = raw.filter((l) => l.start < seconds + 0.5).sort((a, b) => a.start - b.start);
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

const wordy = (c: Copy) => c.lines.filter((l) => l.text).length >= 4;

export function choose(copies: Copy[], info: VideoInfo, named: Named, captions: Caption[] | null): { copy: Copy; lines: Copy['lines']; fit: Found['fit'] } | 'captions' | null {
  const same = copies.filter(wordy).map((c) => ({ ...c, score: c.exactVideo ? 2 : sameSong(c, named.names) })).filter((c) => c.score > 0);
  if (!same.length) return null;
  const exact = same.find((c) => c.exactVideo);
  if (exact) return { copy: exact, lines: exact.lines, fit: 'video' };
  // A copy in the song's own letters before one spelled out in ours.
  const own = same.filter((c) => songScript(c.lines.map((l) => l.text)) !== 'Latn');
  const pool = own.length ? own : same;
  if (!named.altered) {
    const near = pool.filter((c) => c.seconds !== null && Math.abs(c.seconds - info.seconds) <= 1.6);
    if (near.length) { const c = agreed(near); return { copy: c, lines: c.lines, fit: 'length' }; }
    // A copy a little longer or shorter, an album's fade: only where nobody has one that fits.
    if (named.audio) { const c2 = pool.filter((c) => c.seconds !== null && Math.abs(c.seconds - info.seconds) <= 3); if (c2.length) { const c = agreed(c2); return { copy: c, lines: c.lines, fit: 'length' }; } }
  }
  if (!captions) return info.captions.length ? 'captions' : null;
  const tries = [...pool].sort((a, b) => b.score - a.score).slice(0, 6);
  let best: { copy: Copy; lines: Copy['lines']; spread: number } | null = null;
  for (const c of tries) {
    const sung = c.lines.filter((l) => l.text);
    const shift = fitToCaptions(sung, captions);
    if (!shift) continue;
    const spread = Math.max(...shift) - Math.min(...shift);
    if (!best || spread < best.spread) best = { copy: c, spread, lines: moved(sung, shift) };
  }
  return best ? { copy: best.copy, lines: best.lines, fit: 'captions' } : null;
}

/** Another copy knows when each word is sung: its words, moved onto this copy's clock. */
function withWords(got: { copy: Copy; lines: Copy['lines']; fit: Found['fit'] }, copies: Copy[], named: Named): typeof got {
  if (got.lines.some((l) => l.words)) return got;
  const base = got.lines.filter((l) => l.text);
  const script = songScript(base.map((l) => l.text));
  for (const c of copies) {
    if (!c.lines.some((l) => l.words) || !sameSong(c, named.names)) continue;
    const sung = c.lines.filter((l) => l.text);
    if (songScript(sung.map((l) => l.text)) !== script || Math.abs(sung.length - base.length) > base.length * 0.35) continue;
    const shift = fitToCaptions(sung, base.map((l) => ({ start: l.start, end: l.start, text: l.text })), true);
    if (shift) return { copy: c, fit: got.fit, lines: moved(sung, shift) };
  }
  return got;
}
const moved = (lines: Copy['lines'], shift: number[]): Copy['lines'] => lines.map((l, i) => ({ ...l, start: l.start + shift[i], ...(l.end ? { end: l.end + shift[i] } : {}), words: l.words?.map((w) => ({ ...w, start: w.start + shift[i], end: w.end + shift[i] })) ?? null }));

/** Lyrics that the video's makers wrote as its captions, in the language it is sung in. */
export function captionsAsLyrics(captions: Caption[], info: VideoInfo): Copy['lines'] | null {
  const caps = sungCaptions(captions);
  if (caps.length < 10) return null;
  // Speech runs without breaks and in long lines; so does a caption of everything said.
  const long = caps.filter((c) => c.text.length > 90).length;
  if (long > caps.length * 0.15 || caps.length / (info.seconds / 60) > 40) return null;
  return caps.map((c) => ({ start: c.start, end: c.end, text: c.text.replace(/\s*\n\s*/g, ' '), words: null }));
}

interface Gathered { copies: Copy[]; missed: number }
/** Once one site has a copy that fits, the others get this much longer, ms: a site that hangs must not keep the song waiting. */
export const PATIENCE = 1200;
const memory = new Map<string, Promise<Gathered>>();
async function gather(info: VideoInfo, named: Named, fresh = false): Promise<Gathered> {
  if (fresh) memory.delete(info.id);
  const kept = memory.get(info.id);
  if (kept) return kept;
  const job = (async () => {
    let missed = 0;
    const quiet = <T>(p: Promise<T>) => p.catch(() => { missed++; return null; });
    const fits = (c: Copy) => wordy(c) && (c.exactVideo || (!named.altered && c.seconds !== null && Math.abs(c.seconds - info.seconds) <= 1.6 && sameSong(c, named.names) > 0));
    const asked = [
      quiet(unisonByVideo(info.id)),
      ...named.names.slice(0, 4).flatMap((n) => [quiet(lrclib({ track_name: n.title, ...(n.artists[0] ? { artist_name: n.artists[0] } : {}) }))]),
      ...named.names.slice(0, 2).map((n) => quiet(unisonByName(n))),
    ];
    const got: (Copy | Copy[] | null | undefined)[] = asked.map(() => undefined);
    await new Promise<void>((done) => {
      let left = asked.length, waiting = false;
      asked.forEach((p, i) => void p.then((r) => {
        got[i] = r;
        if (!--left) done();
        else if (!waiting && [r].flat().some((c) => c && fits(c))) { waiting = true; setTimeout(done, PATIENCE); }
      }));
    });
    const late = got.filter((r) => r === undefined).length;
    let copies = got.flat().filter((c): c is Copy => !!c);
    if (!copies.some((c) => c.exactVideo || sameSong(c, named.names))) {
      // Singers under other spellings, soundtracks filed under the film: by the title alone, then by all of it.
      const more = await Promise.all([...named.names.slice(0, 2).map((n) => quiet(lrclib({ track_name: n.title }))), quiet(lrclib({ q: `${named.names[0]?.title ?? ''} ${named.names[0]?.artists[0] ?? ''}`.trim() }))]);
      copies = copies.concat(more.flat().filter((c): c is Copy => !!c));
    }
    // Somebody did not answer: what there is will do for now, and is not kept.
    if (missed + late) memory.delete(info.id);
    return { copies, missed: missed + late };
  })();
  memory.set(info.id, job);
  if (memory.size > 40) memory.delete(memory.keys().next().value!);
  return job;
}

export async function find(info: VideoInfo, captions: { own: Caption[] | null; auto: boolean; sung: boolean; lang: string } | null, how: { refused?: Marks[]; fresh?: boolean } = {}): Promise<Answer> {
  const named = readTitle(info.title, info.author);
  if (!mayBeSong(info, named)) return { none: 'not a song' };
  const gathered = await gather(info, named, how.fresh), missed = gathered.missed;
  const refused = (lines: { text: string }[]) => !!how.refused?.some((m) => sameWords(m, lines));
  const copies = gathered.copies.filter((c) => !refused(c.lines));
  let got = choose(copies, info, named, captions?.own ?? null);
  if (got && got !== 'captions') {
    got = withWords(got, copies, named);
    // A copy of the right length can still be timed to another cut: the captions have the last word.
    if (got.fit === 'length' && captions?.own?.length) {
      const sung = got.lines.filter((l) => l.text), shift = fitToCaptions(sung, captions.own, true);
      if (shift && median(shift.map(Math.abs)) > 0.45) got = { ...got, lines: moved(sung, shift), fit: 'captions' };
    }
  }
  if (got === 'captions') return { needsCaptions: true };
  if (!got) {
    // Nobody has it. The video's own captions, when people wrote them.
    const mine = info.captions.some((c) => !c.auto);
    if (mine && !captions) return { needsCaptions: true };
    if (captions?.own && captions.sung && !captions.auto && (named.songlike || info.category === 'Music')) {
      const lines = captionsAsLyrics(captions.own, info);
      if (lines && !refused(lines)) return { found: await dress({ title: named.names[0].title, artist: named.names[0].artists[0] ?? info.author, lines: finish(lines, info.seconds), fit: 'captions-text', credit: null }, captions.lang) };
    }
    return { none: copies.length ? 'no copy fits this video' : 'no lyrics found', ...(missed ? { unsure: true } : {}) };
  }
  const lines = finish(got.lines, info.seconds);
  if (lines.length < 4) return { none: 'too few lines' };
  return { found: await dress({ title: named.names.find((n) => titleAcross(n.title, got.copy.title) > 0.7)?.title ?? got.copy.title, artist: got.copy.artist, lines, fit: got.fit, credit: got.copy.credit }, null), ...(missed ? { unsure: true } : {}) };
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
