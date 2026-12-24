// Decides which lines a song is about. A song has two voices: the lines it keeps coming back to are said
// loud, and the rest is spoken. Loud only means something beside quiet, so loud lines have a share of the
// song and no more. The same song is always directed the same way, and the same words always alike.
import type { Line, Look, Song } from './types';
import { light, wordsOf } from './typeset';

/** How much room a text takes, in Latin letters. */
export function units(text: string): number {
  let n = 0;
  for (const c of text) n += /\s/.test(c) ? 0.4 : /[\u3040-\u9fff\uac00-\ud7af]/.test(c) ? 1.9 : 1;
  return n;
}

export function seeded(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

export const bare = (l: Line) => l.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** How much of a song may be loud. */
export const SHARE = { bold: 0.5, cinema: 0.42 };

/** For every line: is it one of the loud ones? */
export function direct(song: Song, look: Look): boolean[] {
  const L = song.lines;
  // Every different line once, with what it weighs: how often the song returns to it, and how short it is.
  const lines = new Map<string, { n: number; weight: number }>();
  L.forEach((line, i) => {
    const key = bare(line), got = lines.get(key);
    const u = units(line.text), time = line.end - line.start;
    const opens = i > 0 && line.start - L[i - 1].end > 3 ? 0.12 : 0;
    let weight = Math.min(1, (line.repeats - 1) / 4) + (u <= 17 ? 0.4 : u <= 30 ? 0.22 : 0) + opens;
    // Too long to be loud, gone too soon to be read, or nothing but a sound.
    if (u > 70 || time < 0.7) weight = -1;
    else if (wordsOf(line.text).every(light)) weight -= 0.5;
    if (got) { got.n++; got.weight = Math.min(got.weight, weight); } else lines.set(key, { n: 1, weight });
  });
  const room = L.length * (look === 'cinema' ? SHARE.cinema : SHARE.bold);
  const large = new Set<string>();
  let used = 0;
  for (const [key, l] of [...lines].sort((a, b) => b[1].weight - a[1].weight)) if (l.weight > 0 && used + l.n <= room) { large.add(key); used += l.n; }
  return L.map((line) => large.has(bare(line)));
}
