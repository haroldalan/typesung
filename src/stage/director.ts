// Decides how each line is staged. A song has two voices: verses are spoken, in one size and one
// hand from beginning to end; the lines it keeps coming back to are set large. Loud only means
// something beside quiet, so large lines have a share of the song and no more.
// The same song is always directed the same way, and the same words are always set the same way.
import type { Line, Look, Song } from './types';
import { light, lockup, paragraph, wordsOf, type Block } from './typeset';
import type { VoiceName } from './fonts';

export type Kind = 'title' | 'hero' | 'lockup' | 'verse' | 'single' | 'echo';
export interface Shot { kind: Kind; behind: boolean }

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

const bare = (l: Line) => l.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** How much of a song may be set large. */
export const SHARE = { film: 0.45, still: 0.55, cinema: 0.42 };

/** One plan for the whole song. */
export function direct(song: Song, look: Look): Shot[] {
  const L = song.lines;
  // Every different line once, with what it weighs: how often the song returns to it, and how short it is.
  const lines = new Map<string, { n: number; weight: number }>();
  L.forEach((line, i) => {
    const key = bare(line), got = lines.get(key);
    const u = units(line.text), time = line.end - line.start;
    const opens = i > 0 && line.start - L[i - 1].end > 3 ? 0.12 : 0;
    let weight = Math.min(1, (line.repeats - 1) / 4) + (u <= 17 ? 0.4 : u <= 30 ? 0.22 : 0) + opens;
    // Too long to be large, gone too soon to be read large, or nothing but a sound.
    if (u > 58 || time < 0.9) weight = -1;
    else if (wordsOf(line.text).every(light)) weight -= 0.5;
    if (got) { got.n++; got.weight = Math.min(got.weight, weight); } else lines.set(key, { n: 1, weight });
  });
  const room = L.length * (look === 'cinema' ? SHARE.cinema : song.picture === 'film' ? SHARE.film : SHARE.still);
  const large = new Set<string>();
  let used = 0;
  for (const [key, l] of [...lines].sort((a, b) => b[1].weight - a[1].weight)) if (l.weight > 0 && used + l.n <= room) { large.add(key); used += l.n; }
  const out: Shot[] = [];
  L.forEach((line, i) => {
    const key = bare(line), u = units(line.text), n = wordsOf(line.text).length;
    let kind: Kind = 'verse';
    if (large.has(key)) {
      const again = i > 0 && bare(L[i - 1]) === key;
      if (look !== 'cinema' && again && u <= 16 && line.repeats >= 3 && out[i - 1].kind !== 'echo') kind = 'echo';
      else if (look !== 'cinema' && line.words && n >= 2 && n <= 4 && line.repeats >= 3 && (line.end - line.start) / n > 0.34 && seeded(song.id + key)() < 0.35) kind = 'single';
      else kind = u <= 17 ? 'hero' : 'lockup';
    }
    out.push({ kind, behind: kind !== 'verse' || look === 'cinema' });
  });
  return out;
}

export interface Set { block: Block; words: string[]; /** Copies above and below (echo). */ copies: number; copyStep: number }

/** Sets a line's words for a shot on a stage of W by H. */
export function setLine(text: string, shot: Shot, look: Look, W: number, H: number, rnd: () => number, /** No film behind: the words are the picture. */ alone = false): Set {
  const words = wordsOf(text);
  const gap = H * 0.022;
  const u = units(text);
  const soft = look === 'cinema';
  const narrow = W / H < 1.2;
  if (shot.kind === 'hero' || shot.kind === 'title') {
    const voice: VoiceName = soft ? (rnd() < 0.6 ? 'italic' : 'serif') : 'loud';
    const rows = narrow ? 3 : u > 11 && words.length > 1 ? 2 : 1;
    const wide = soft ? 0.66 : 0.76;
    const short = Math.min(1, 0.38 + u * 0.09);
    const block = lockup({ words, voice, width: W * wide * (narrow ? 1 : short), height: H * (rows === 1 ? (soft ? 0.3 : 0.34) : 0.5), maxRows: rows, gap, minSize: H * 0.1, maxRowHeight: H * (soft ? 0.3 : 0.36), align: 'center' });
    return { block, words, copies: 0, copyStep: 0 };
  }
  if (shot.kind === 'echo') {
    const block = lockup({ words, voice: soft ? 'italic' : 'loud', width: W * 0.9, height: H * 0.2, maxRows: 1, gap, minSize: 0, maxRowHeight: H * 0.2, align: 'center' });
    return { block, words, copies: 1, copyStep: block.h + H * 0.03 };
  }
  if (shot.kind === 'single') {
    // Every word on its own, each as large as it goes; laid on top of one another.
    const blocks = words.map((w) => lockup({ words: [w], voice: soft ? 'italic' : 'loud', width: W * 0.86, height: H * 0.56, maxRows: 1, gap: 0, minSize: 0, maxRowHeight: H * 0.52, align: 'center' }));
    const w = Math.max(...blocks.map((b) => b.w)); const h = Math.max(...blocks.map((b) => b.h));
    const pieces = blocks.flatMap((b, i) => b.pieces.map((p) => ({ ...p, index: i, row: 0, x: p.x + (w - b.w) / 2, y: p.y + (h - b.h) / 2 })));
    return { block: { pieces, w, h, rows: 1 }, words, copies: 0, copyStep: 0 };
  }
  if (shot.kind === 'lockup') {
    const share = narrow ? 0.88 : u < 26 ? 0.46 : u < 44 ? 0.52 : 0.58;
    // In the quiet look one row leans: roman, italic, roman.
    const voice = soft ? (row: number, rows: number): VoiceName => (rows > 1 && row === rows - 1 ? 'italic' : 'serif') : 'loud';
    const block = lockup({ words, voice, width: W * share, height: H * (soft ? 0.4 : 0.5), maxRows: narrow ? 6 : 3, gap: soft ? gap * 1.6 : gap, minSize: H * 0.07, maxRowHeight: H * 0.28, align: 'left' });
    return { block, words, copies: 0, copyStep: 0 };
  }
  return verse(words, look, W, H, W * (narrow ? 0.86 : alone ? 0.68 : soft ? 0.36 : 0.48), alone ? 1.7 : 1);
}

/** One size, whatever the line says: verses follow each other as one text. */
function verse(words: string[], look: Look, W: number, H: number, width: number, scale = 1): Set {
  const soft = look === 'cinema', size = Math.min(H * (soft ? 0.105 : 0.086) * scale, W * 0.075);
  return { block: paragraph(words, soft ? 'serif' : 'plain', size, width, 'left', soft ? 1.06 : 1.14, 4), words, copies: 0, copyStep: 0 };
}

/** The line as a tall column, to stand beside somebody. */
export function column(text: string, kind: Kind, look: Look, W: number, H: number): Set | null {
  const words = wordsOf(text);
  if (words.length < 2 || W / H < 1.2) return null;
  if (kind === 'verse') return verse(words, look, W, H, W * (look === 'cinema' ? 0.27 : 0.34));
  const soft = look === 'cinema', gap = H * 0.022;
  const voice = soft ? (row: number, rows: number): VoiceName => (rows > 1 && row === rows - 1 ? 'italic' : 'serif') : 'loud';
  const block = lockup({ words, voice, width: W * (soft ? 0.32 : 0.33), height: H * (soft ? 0.46 : 0.56), maxRows: Math.min(5, words.length), gap: soft ? gap * 1.5 : gap, minSize: H * 0.075, maxRowHeight: H * 0.3, align: 'left' });
  return { block, words, copies: 0, copyStep: 0 };
}

/** The line along the foot of the picture, for a frame with no room in it. */
export function strip(text: string, look: Look, W: number, H: number): Set {
  const words = wordsOf(text), u = units(text), narrow = W / H < 1.2;
  if (look === 'cinema') return { block: paragraph(words, 'serif', H * (u < 30 ? 0.112 : 0.09), W * (narrow ? 0.86 : 0.66), 'center', 1.14), words, copies: 0, copyStep: 0 };
  const rows = narrow ? 3 : u > 34 ? 2 : 1;
  return { block: lockup({ words, voice: 'loud', width: W * (narrow ? 0.9 : Math.min(0.88, 0.3 + u * 0.024)), height: H * (rows === 1 ? 0.17 : 0.25), maxRows: rows, gap: H * 0.016, minSize: 0, maxRowHeight: H * 0.17, align: 'center' }), words, copies: 0, copyStep: 0 };
}
