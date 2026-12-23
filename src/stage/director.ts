// Decides how each line is staged: how big, in which hand, in front of or behind the people.
// The same song is always directed the same way.
import type { Line, Look, Song } from './types';
import { lockup, paragraph, wordsOf, type Block } from './typeset';
import type { VoiceName } from './fonts';

export type Kind = 'title' | 'hero' | 'lockup' | 'whisper' | 'single' | 'echo';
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

const same = (a?: Line, b?: Line) => !!a && !!b && a.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === b.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** One plan for the whole song. */
export function direct(song: Song, look: Look): Shot[] {
  const rnd = seeded(song.id + look);
  const out: Shot[] = [];
  song.lines.forEach((line, i) => {
    const u = units(line.text);
    const time = line.end - line.start;
    const n = wordsOf(line.text).length;
    const prev = out[i - 1]?.kind;
    const hook = line.repeats >= 2;
    const r = rnd();
    let kind: Kind;
    if (look === 'cinema') kind = u <= 18 && (hook || r < 0.6) ? 'hero' : (hook ? u <= 62 : u <= 46 && (prev === 'whisper' || r < 0.42)) && time > 1.3 ? 'lockup' : 'whisper';
    else if (same(line, song.lines[i - 1]) && u <= 26 && prev !== 'echo') kind = 'echo';
    else if (line.words && n >= 2 && n <= 5 && hook && time / n > 0.24 && r < 0.4 && prev !== 'single') kind = 'single';
    else if (u <= 17) kind = 'hero';
    else if (u > 74 || time < 1.1) kind = 'whisper';
    else kind = !hook && r < 0.3 && prev !== 'whisper' ? 'whisper' : 'lockup';
    // Without a film behind them the words are the whole picture: nothing is said quietly twice running.
    if (song.picture !== 'film' && kind === 'whisper' && u <= 70 && time > 0.9 && (prev === 'whisper' || r < 0.7)) kind = 'lockup';
    out.push({ kind, behind: kind !== 'whisper' });
  });
  return out;
}

export interface Set { block: Block; words: string[]; /** Copies above and below (echo). */ copies: number; copyStep: number }

/** Sets a line's words for a shot on a stage of W by H. */
export function setLine(text: string, shot: Shot, look: Look, W: number, H: number, rnd: () => number): Set {
  const words = wordsOf(text);
  const gap = H * 0.022;
  const u = units(text);
  const soft = look === 'cinema';
  const narrow = W / H < 1.2;
  if (shot.kind === 'hero' || shot.kind === 'title') {
    const voice: VoiceName = soft ? (rnd() < 0.6 ? 'italic' : 'serif') : 'loud';
    const rows = narrow ? 3 : u > 11 && words.length > 1 ? 2 : 1;
    const wide = soft ? 0.74 : 0.92;
    const short = Math.min(1, 0.38 + u * 0.09);
    const block = lockup({ words, voice, width: W * wide * (narrow ? 1 : short), height: H * (rows === 1 ? (soft ? 0.36 : 0.46) : 0.64), maxRows: rows, gap, minSize: H * 0.1, maxRowHeight: H * (soft ? 0.36 : 0.5), align: 'center' });
    return { block, words, copies: 0, copyStep: 0 };
  }
  if (shot.kind === 'echo') {
    const block = lockup({ words, voice: soft ? 'italic' : 'loud', width: W * 0.9, height: H * 0.2, maxRows: 1, gap, minSize: 0, maxRowHeight: H * 0.24, align: 'center' });
    return { block, words, copies: 2, copyStep: block.h + H * 0.03 };
  }
  if (shot.kind === 'single') {
    // Every word on its own, each as large as it goes; laid on top of one another.
    const blocks = words.map((w) => lockup({ words: [w], voice: soft ? 'italic' : 'loud', width: W * 0.86, height: H * 0.56, maxRows: 1, gap: 0, minSize: 0, maxRowHeight: H * 0.52, align: 'center' }));
    const w = Math.max(...blocks.map((b) => b.w)); const h = Math.max(...blocks.map((b) => b.h));
    const pieces = blocks.flatMap((b, i) => b.pieces.map((p) => ({ ...p, index: i, row: 0, x: p.x + (w - b.w) / 2, y: p.y + (h - b.h) / 2 })));
    return { block: { pieces, w, h, rows: 1 }, words, copies: 0, copyStep: 0 };
  }
  if (shot.kind === 'lockup') {
    const share = narrow ? 0.88 : u < 26 ? 0.56 : u < 44 ? 0.64 : 0.72;
    // In the quiet look one row leans: roman, italic, roman.
    const voice = soft ? (row: number, rows: number): VoiceName => (rows > 1 && row === rows - 1 ? 'italic' : 'serif') : 'loud';
    const block = lockup({ words, voice, width: W * share, height: H * (soft ? 0.46 : 0.68), maxRows: narrow ? 6 : 4, gap: soft ? gap * 1.6 : gap, minSize: H * 0.07, maxRowHeight: H * 0.36, align: rnd() < 0.72 ? 'left' : 'right' });
    return { block, words, copies: 0, copyStep: 0 };
  }
  const size = H * (soft ? (u < 30 ? 0.112 : 0.09) : u < 40 ? 0.108 : 0.088);
  const block = paragraph(words, rnd() < 0.5 || soft ? 'serif' : 'italic', size, W * (narrow ? 0.86 : 0.62), soft ? 'center' : 'left', 1.14);
  return { block, words, copies: 0, copyStep: 0 };
}

/** The line as a tall column, to stand beside somebody. */
export function column(text: string, look: Look, W: number, H: number): Set | null {
  const words = wordsOf(text);
  if (words.length < 2 || W / H < 1.2) return null;
  const soft = look === 'cinema', gap = H * 0.022;
  const voice = soft ? (row: number, rows: number): VoiceName => (rows > 1 && row === rows - 1 ? 'italic' : 'serif') : 'loud';
  const block = lockup({ words, voice, width: W * (soft ? 0.36 : 0.38), height: H * (soft ? 0.52 : 0.7), maxRows: Math.min(6, words.length), gap: soft ? gap * 1.5 : gap, minSize: H * 0.075, maxRowHeight: H * 0.3, align: 'left' });
  return { block, words, copies: 0, copyStep: 0 };
}

/** The line along the foot of the picture, for a frame with no room in it. */
export function strip(text: string, look: Look, W: number, H: number): Set {
  const words = wordsOf(text), u = units(text), narrow = W / H < 1.2;
  if (look === 'cinema') return { block: paragraph(words, 'serif', H * (u < 30 ? 0.112 : 0.09), W * (narrow ? 0.86 : 0.66), 'center', 1.14), words, copies: 0, copyStep: 0 };
  const rows = narrow ? 3 : u > 34 ? 2 : 1;
  return { block: lockup({ words, voice: 'loud', width: W * (narrow ? 0.9 : Math.min(0.88, 0.3 + u * 0.024)), height: H * (rows === 1 ? 0.17 : 0.25), maxRows: rows, gap: H * 0.016, minSize: 0, maxRowHeight: H * 0.17, align: 'center' }), words, copies: 0, copyStep: 0 };
}
