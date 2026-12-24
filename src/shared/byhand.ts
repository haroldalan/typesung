// The song is known, but not where it begins in this video: no captions, no word from YouTube. The listener's ear says it, once.
import type { Found } from './video';

/** From hearing a word to pressing a button, s. */
const REACTION = 0.25;
/** The listener pressed at `at` s of the video, hearing line `line`: how far the video runs behind the song. */
export const shiftAt = (f: Found, line: number, at: number): number => Math.round((at - REACTION - (f.lines[line]?.start ?? 0)) * 100) / 100;
/** The lyrics, laid where the listener heard them. */
export function laid(f: Found, by: number): Found {
  return { ...f, fit: 'hand', lines: f.lines.map((l) => ({ ...l, start: l.start + by, end: l.end + by, words: l.words?.map((w) => ({ ...w, start: w.start + by, end: w.end + by })) ?? null })).filter((l) => l.end > 0) };
}
