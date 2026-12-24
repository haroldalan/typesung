// How a video lines up with its song's release: YouTube Music knows, for switching between the two while they play.
// It tells only a listener who is signed in; entrypoints/page.content.ts asks, from YouTube's own page.

/** From `video` s of the video and `song` s of the release on, `length` s are the same sound. */
export interface Stretch { video: number; song: number; length: number }
export interface Align { /** The release's id. */ song: string; seconds: number | null; stretches: Stretch[] }

type Json = Record<string, any>;
function* every(o: unknown, key: string, depth = 0): Generator<any> {
  if (!o || typeof o !== 'object' || depth > 40) return;
  if (key in o) yield (o as Json)[key];
  for (const k in o) yield* every((o as Json)[k], key, depth + 1);
}
const clock = (r: any): number | null => { const p = String(r?.lengthText?.runs?.[0]?.text ?? '').split(':').map(Number); return p.length > 1 && p.every(Number.isFinite) ? p.reduce((a, b) => a * 60 + b, 0) : null; };

/** In YouTube Music's answer about this video. Null: it has no release, or doesn't say how they line up. */
export function alignIn(json: unknown, id: string): Align | null {
  for (const w of every(json, 'playlistPanelVideoWrapperRenderer')) {
    const first = w?.primaryRenderer?.playlistPanelVideoRenderer;
    for (const c of w?.counterpart ?? []) {
      const second = c?.counterpartRenderer?.playlistPanelVideoRenderer;
      // Either may be the one it puts first.
      const turned = second?.videoId === id, song = turned ? first : second;
      if ((!turned && first?.videoId !== id) || typeof song?.videoId !== 'string') continue;
      const stretches = (c.segmentMap?.segment ?? []).map((s: any): Stretch => {
        const a = Number(s.primaryVideoStartTimeMilliseconds ?? 0) / 1000, b = Number(s.counterpartVideoStartTimeMilliseconds ?? 0) / 1000;
        return { video: turned ? b : a, song: turned ? a : b, length: Number(s.durationMilliseconds ?? 0) / 1000 };
      }).filter((s: Stretch) => s.length > 0 && s.video >= 0 && s.song >= 0);
      if (stretches.length) return { song: song.videoId, seconds: clock(song), stretches: stretches.sort((x: Stretch, y: Stretch) => x.video - y.video) };
    }
  }
  return null;
}

interface Timed { start: number; end?: number; text: string; words: { text: string; start: number; end: number }[] | null }
/** A line that begins this near a stretch, s, belongs to it: the joins are not cut to the word. */
const NEAR = 1.5;
/** The release's lines, where the video has them: moved, left out where it was cut, twice where it plays twice. */
export function placed<L extends Timed>(lines: L[], stretches: Stretch[]): L[] {
  const out: L[] = [];
  const move = (l: L, s: Stretch) => { const by = s.video - s.song, words = l.words?.map((w) => ({ ...w, start: w.start + by, end: w.end + by })) ?? null; if (l.start + by >= 0) out.push({ ...l, start: l.start + by, ...(l.end !== undefined ? { end: l.end + by } : {}), words }); };
  const off = (l: L, s: Stretch) => Math.max(s.song - l.start, l.start - (s.song + s.length), 0);
  for (const l of lines) {
    const inside = stretches.filter((s) => l.start >= s.song && l.start < s.song + s.length);
    if (inside.length) { for (const s of inside) move(l, s); continue; }
    const nearest = stretches.reduce((a, b) => (off(l, b) < off(l, a) ? b : a));
    if (off(l, nearest) <= NEAR) move(l, nearest);
  }
  // Where the video leaves the song for a scene, the words stop.
  stretches.forEach((s, i) => { const next = stretches[i + 1]; if (next && next.video - (s.video + s.length) > NEAR) out.push({ start: s.video + s.length, text: '', words: null } as L); });
  return out.sort((a, b) => a.start - b.start);
}
