// Where a video stops being its song: a scene before it, talk in the middle, credits after. SponsorBlock's volunteers mark these by hand.
import type { Stretch } from './align';

/** From `from` s to `to` s of the video there is something other than the song. */
export interface Cut { from: number; to: number }

/** SponsorBlock's answer names every video whose hash begins alike: this one's marks, in order, none over another. */
export function cutsIn(json: unknown, id: string, seconds: number): Cut[] {
  const mine = Array.isArray(json) ? json.find((v) => v?.videoID === id) : null, out: Cut[] = [];
  const marks = (Array.isArray(mine?.segments) ? mine.segments : []).filter((s: any) => (s?.actionType ?? 'skip') === 'skip' && s?.category === 'music_offtopic' && Array.isArray(s.segment)
    // Marked when the video was another length: it has been cut since.
    && !(s.videoDuration > 0 && Math.abs(s.videoDuration - seconds) > 2));
  for (const [a, b] of marks.map((s: any) => s.segment.map(Number)).sort((x: number[], y: number[]) => x[0] - y[0])) {
    const from = Math.max(0, a), to = Math.min(seconds, b), last = out[out.length - 1];
    if (!(to > from)) continue;
    if (last && from <= last.to + 0.3) last.to = Math.max(last.to, to); else out.push({ from, to });
  }
  return out;
}

/** What is left is the song, played through. */
export function songIn(cuts: Cut[], seconds: number): Stretch[] {
  const out: Stretch[] = [];
  let at = 0, song = 0;
  for (const c of [...cuts, { from: seconds, to: seconds }]) { const length = c.from - at; if (length > 0.3) { out.push({ video: at, song, length }); song += length; } at = c.to; }
  return out;
}
