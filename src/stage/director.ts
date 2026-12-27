// Decides how a song is told: which lines it is about, how it builds up, and which two or three moments are its great ones.
// Which lines it is about: A song has two voices: the lines it keeps coming back to are said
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

/** A line's part in the whole. */
export interface Role {
  /** 0..1: how far the song has opened up by now. It begins held back, opens with its first refrain, falls back a little for each verse, and is widest at the end. */
  force: number;
  /** One of the song's great moments, for which the large effects are kept. */
  great: boolean;
  /** How good a great moment it would make. */
  worth: number;
}
/** A line worth less than that is never one. */
const WORTHY = 0.55;
/** Seconds between two great moments at least: what comes often is no event. */
export const APART = 32;

/** The passages a song comes back to: runs of lines that are sung again elsewhere in the same order. */
export function refrains(lines: Line[]): [number, number][] {
  const keys = lines.map(bare), pairs = new Map<string, number[]>();
  for (let i = 0; i + 1 < keys.length; i++) { const k = `${keys[i]}\n${keys[i + 1]}`; pairs.set(k, [...(pairs.get(k) ?? []), i]); }
  const on = keys.map(() => false);
  // Two lines sung again at once are an echo; a refrain comes back after something else.
  for (const at of pairs.values()) if (at.some((i) => lines[i].start - lines[at[0]].start > 20)) for (const i of at) on[i] = on[i + 1] = true;
  const out: [number, number][] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    let j = i; while (j + 1 < on.length && lines[j + 1].start - lines[j].end < 6 && (on[j + 1] || (on[j + 2] && lines[j + 2].start - lines[j + 1].end < 6))) j++;
    if (lines[j].end - lines[i].start > 5) out.push([i, j]);
    i = j;
  }
  return out;
}

/** Words that hold a sentence together: none of them is ever what a line is about, unless it has no other. */
const PLAIN = new Set('i im ive id ill me my mine you your youre youve youll u ur we were weve us our he hes his him she shes her they theyre them their it its this that thats these those there theres here is am are was were be been being do does did dont doesnt didnt done can cant could couldnt will wont would wouldnt shall should must may might have has had havent aint isnt wasnt gonna wanna gotta gon got get gets let lets just so too very really then than when where what whats who how why which if or but not no as at by for from in into like of off on out over to up with about all some any every again now still even ever cause cuz because and a an the only much more go goin going come em myself yourself something anything everything nothing one ones thing things'.split(' '));
export const joins = (word: string) => PLAIN.has(word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));

const plainly = (s: string) => s.toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^\p{L}\p{N}\p{M}\s]/gu, '').replace(/\s+/g, ' ').trim();
/** Does the line say what the song is called? */
export function names(line: Line, title: string): boolean { const t = plainly(title); return units(t) >= 3 && ` ${plainly(line.text)} `.includes(` ${t} `); }

export function roles(song: Song, loud: boolean[]): Role[] {
  const L = song.lines, n = L.length; if (!n) return [];
  const parts = refrains(L), last = parts.length - 1, from = L[0].start, long = Math.max(1, L[n - 1].end - from), part = (i: number) => parts.findIndex(([a, b]) => i >= a && i <= b);
  const force = L.map((l, i) => {
    const far = (l.start - from) / long, p = part(i);
    // Never the same thing twice: a song that has no refrain opens slowly.
    if (last < 1) return 0.25 + 0.6 * far;
    if (p >= 0) return p === last ? 1 : 0.68 + 0.2 * (p / last);
    return i < parts[0][0] ? 0.12 + 0.2 * ((l.start - from) / Math.max(1, L[parts[0][0]].start - from)) : 0.42 + 0.2 * far;
  });
  // The great ones: where a refrain begins, after a silence, where the song says its own name; late rather than early.
  const worth = L.map((l, i) => {
    const far = (l.start - from) / long, u = units(l.text), time = Math.min(l.end, L[i + 1]?.start ?? Infinity) - l.start, p = part(i), still = i ? l.start - L[i - 1].end : 0;
    const called = names(l, song.title), opens = p >= 0 && i - parts[p][0] < 2;
    if ((!loud[i] && !called && !opens) || time < 1.1 || u > 70 || l.start - from < Math.min(20, long * 0.1) || wordsOf(l.text).every(light)) return 0;
    // A chant of a word or two, or a line of nothing but small ones, says too little.
    const said = new Set(wordsOf(l.text).filter((x) => !light(x) && !joins(x)).flatMap((x) => plainly(x).split(' ')).filter(Boolean)), each = l.text.split(/[\s-]+/).map(plainly).filter(Boolean), again = each.length > 2 && new Set(each).size < each.length * 0.5;
    if ((!said.size || again) && !called) return 0;
    let w = (loud[i] ? 0.2 : 0.05) + 0.25 * far + (u <= 18 ? 0.2 : u > 34 ? -0.3 : 0) + Math.min(0.2, (time - 1.1) * 0.1);
    if (opens) w += 0.45 - 0.15 * (i - parts[p][0]);
    if (p === 0 || p === last) w += 0.2;
    if (still > 4) w += 0.2;
    if (called) w += 0.4;
    return w;
  });
  const most = long < 100 ? 2 : 3, great = new Set<number>();
  while (great.size < most) { const i = nextGreat(L, worth, [...great], -Infinity); if (i === null) break; great.add(i); }
  return force.map((f, i) => ({ force: great.has(i) ? Math.max(f, 0.8) : f, great: great.has(i), worth: worth[i] }));
}
/** The best line for a great moment after `from`, well apart from those there are. */
export function nextGreat(lines: Line[], worth: number[], great: number[], from: number): number | null {
  let best: number | null = null;
  worth.forEach((w, i) => { if (w > WORTHY && lines[i].start > from && (best === null || w > worth[best]) && great.every((g) => Math.abs(lines[g].start - lines[i].start) >= APART)) best = i; });
  return best;
}
