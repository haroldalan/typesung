// How the most watched videos line up with their songs' releases, carried along: YouTube Music tells only a listener who is signed in, and these are asked for most.
// lineups.json is written by tools/lineups.mjs. Numbers and ids only: the lyrics themselves come from where they always do.
import type { Align } from '../shared/align';
import carried from './lineups.json';

/** The release's id, its length, then for each stretch: where it begins in the video, where in the release, how long it is. All in seconds. */
type Row = [string, number | null, ...number[]];
/** Lyrics that YouTube Music or somebody else timed to another recording than the video plays, by ear: all lines so much later, s, where the first sung line stands at the second number. */
type Heard = [number, number];
const { lineups: rows, heard } = carried as unknown as { lineups: Record<string, Row>; heard: Record<string, Heard> };

export function lineUp(id: string, /** The video's length. */ seconds: number): Align | null {
  if (!Object.hasOwn(rows, id)) return null;
  const [song, length, ...n] = rows[id], stretches = [];
  for (let i = 0; i + 2 < n.length; i += 3) stretches.push({ video: n[i], song: n[i + 1], length: n[i + 2] });
  // Trimmed since, in YouTube's own editor: it says nothing about what is left.
  return stretches.length && stretches.every((s) => s.video + s.length <= seconds + 2) ? { song, seconds: length, stretches } : null;
}

/** How much later these lines are sung than they say. Known for one copy's times: another copy, or a mended one, is left as it is. */
export function lateBy(id: string, lines: { start: number; text: string }[]): number {
  const h = Object.hasOwn(heard, id) ? heard[id] : null, first = lines.find((l) => l.text)?.start;
  return h && first !== undefined && Math.abs(first - h[1]) < 0.06 ? h[0] : 0;
}
