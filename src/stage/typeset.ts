// Sets a line of lyrics as a designer would: rows of words fitted to one block, each row at
// its own size, measured by the ink of the letters and not by their boxes.
import { VOICES, type Voice, type VoiceName } from './fonts';

export interface Piece {
  /** Which word of the line this is (a piece may hold a whole word only). */
  index: number;
  text: string;
  voice: VoiceName;
  size: number;
  stretch: CanvasFontStretch;
  /** Ink box in the block, px. */
  x: number; y: number; w: number; h: number;
  /** From the ink box's corner to the pen position. */
  penX: number; penY: number;
  row: number;
}
export interface Block { pieces: Piece[]; w: number; h: number; rows: number }

const STRETCHES: CanvasFontStretch[] = ['extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded'];
const probe = new OffscreenCanvas(8, 8).getContext('2d')!;
const PROBE = 200;

export function setFont(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, v: Voice, size: number, stretch: CanvasFontStretch) {
  ctx.font = `${v.weight} ${size}px ${v.family}`;
  ctx.fontStretch = v.elastic ? stretch : 'normal';
  ctx.letterSpacing = `${(v.tracking * size).toFixed(2)}px`;
  ctx.fontKerning = 'normal';
  ctx.textBaseline = 'alphabetic';
}

interface Ink { left: number; right: number; up: number; down: number; advance: number }
const inks = new Map<string, Ink>();
/** The ink of a text at size 1. */
function ink(text: string, voice: VoiceName, stretch: CanvasFontStretch): Ink {
  const key = `${voice}|${stretch}|${text}`;
  let r = inks.get(key);
  if (!r) {
    setFont(probe, VOICES[voice], PROBE, stretch);
    const m = probe.measureText(text);
    r = { left: -m.actualBoundingBoxLeft / PROBE, right: m.actualBoundingBoxRight / PROBE, up: m.actualBoundingBoxAscent / PROBE, down: m.actualBoundingBoxDescent / PROBE, advance: m.width / PROBE };
    if (inks.size > 4000) inks.clear();
    inks.set(key, r);
  }
  return r;
}
export const forgetInk = () => inks.clear();

export const written = (text: string, voice: VoiceName) => (VOICES[voice].caps ? text.toLocaleUpperCase() : text);

interface Row { words: { index: number; ink: Ink; text: string }[]; width: number; up: number; down: number; stretch: CanvasFontStretch; voice: VoiceName }
/** A row of words at size 1: its ink width and height. */
function rowOf(words: { index: number; text: string }[], voice: VoiceName, stretch: CanvasFontStretch): Row {
  const v = VOICES[voice];
  const got = words.map((w) => ({ ...w, ink: ink(w.text, voice, stretch) }));
  let width = 0;
  got.forEach((g, i) => { width += g.ink.right - g.ink.left; if (i) width += v.space; });
  return { words: got, width, up: Math.max(...got.map((g) => g.ink.up)), down: Math.max(...got.map((g) => g.ink.down)), stretch, voice };
}

/** Words that carry no weight: a poster never shouts them. */
const LIGHT = new Set('you we he she they a an and the of to in on at by for from with as is it its it\'s be am are was or but so that this than then if i\'m i you\'re my your me de la el los las un una y o que en del al mi tu se lo le les et du des je ka ke ki ko se hai'.split(' '));
/** Sung sounds: ah-oh, ayy, na na, yeah. */
const SOUND = /^(?:a+y*h*|o+h*|u+h+|e+h*|h[ae]*y+|h[ua]+h?|m+|hm+|y+e+a*h*|ya+h*|wo+a*h*|la+|na+|da+|do+|ba+|ooh+|아+|오+|우+|예+|야+)$/;
export const light = (w: string) => {
  const bare = w.toLowerCase().replace(/\u2019/g, "'").replace(/[^\p{L}\p{N}\p{M}'-]/gu, '');
  return LIGHT.has(bare) || bare.split('-').every((p) => !p || SOUND.test(p));
};

export interface LockupOptions { words: string[]; voice: VoiceName | ((row: number, rows: number) => VoiceName); width: number; height: number; maxRows: number; gap: number; align?: 'left' | 'right' | 'center'; minSize: number; maxRowHeight: number }

/** Rows of words, every row drawn to the same width: a poster's lockup. Tries every way to break the line. */
export function lockup(o: LockupOptions): Block {
  const n = o.words.length;
  const cuts = Math.min(1 << Math.max(0, n - 1), 1 << 11);
  let best: { score: number; rows: { row: Row; size: number }[] } | null = null;
  for (let mask = 0; mask < cuts; mask++) {
    const groups: { index: number; text: string }[][] = [[]];
    for (let i = 0; i < n; i++) {
      groups[groups.length - 1].push({ index: i, text: o.words[i] });
      if (i < n - 1 && mask & (1 << i)) groups.push([]);
    }
    if (groups.length > o.maxRows) continue;
    const ideal = (o.height - o.gap * (groups.length - 1)) / groups.length;
    const rows = groups.map((g, gi) => {
      const voice = typeof o.voice === 'function' ? o.voice(gi, groups.length) : o.voice;
      const text = g.map((w) => ({ index: w.index, text: written(w.text, voice) }));
      let pick: { row: Row; size: number; off: number } | null = null;
      for (const st of VOICES[voice].elastic ? STRETCHES : (['normal'] as CanvasFontStretch[])) {
        const row = rowOf(text, voice, st);
        const size = Math.min(o.width / row.width, o.maxRowHeight / (row.up + row.down * 0.6));
        const h = size * (row.up + row.down * 0.6);
        const off = Math.abs(Math.log(h / ideal)) + (st === 'normal' || st === 'semi-expanded' ? 0 : 0.03);
        if (!pick || off < pick.off) pick = { row, size, off };
      }
      return pick!;
    });
    // A row of nothing but small words or sounds doesn't fill the block: it stays under the rows that say something.
    const weak = groups.map((g) => g.every((w) => light(w.text)));
    const tall = (r: { row: Row; size: number }) => r.size * (r.row.up + r.row.down * 0.6);
    const said = Math.min(...rows.filter((_, i) => !weak[i]).map(tall));
    if (Number.isFinite(said)) rows.forEach((r, i) => { if (weak[i] && tall(r) > said * 0.6) r.size *= (said * 0.6) / tall(r); });
    const hs = rows.map(tall);
    const total = hs.reduce((a, b) => a + b, 0) + o.gap * (rows.length - 1);
    const filled = rows.map((r) => (r.size * r.row.width) / o.width);
    let score = Math.abs(Math.log(total / o.height)) * 2.2 + (total > o.height ? (total / o.height - 1) * 8 : 0);
    score += Math.max(...hs) / Math.min(...hs) > 3 ? 0.6 : 0;
    score += rows.filter((r) => r.size < o.minSize).length * 1.5;
    score += filled.reduce((a, f, i) => a + (weak[i] ? 0 : (1 - f) * 1.1), 0);
    // The biggest row says something.
    if (n > 2) { score += weak.filter(Boolean).length * 0.4; if (weak[hs.indexOf(Math.max(...hs))]) score += 2.4; }
    // A row left holding one tiny word reads as a mistake.
    score += groups.filter((g) => g.length === 1 && [...g[0].text].length <= 2 && n > 2).length * 0.5;
    if (!best || score < best.score) best = { score, rows };
  }
  const pieces: Piece[] = [];
  let y = 0;
  let w = 0;
  const shrink = (() => {
    const total = best!.rows.reduce((a, r) => a + r.size * (r.row.up + r.row.down * 0.6), 0) + o.gap * (best!.rows.length - 1);
    return Math.min(1, o.height / total);
  })();
  best!.rows.forEach(({ row, size: s0 }, ri) => {
    const size = s0 * shrink;
    let x = 0;
    const rowW = row.width * size;
    const lead = o.align === 'right' ? o.width * shrink - rowW : o.align === 'center' ? (o.width * shrink - rowW) / 2 : 0;
    for (const g of row.words) {
      const wpx = (g.ink.right - g.ink.left) * size;
      const hpx = (g.ink.up + g.ink.down) * size;
      const top = y + (row.up - g.ink.up) * size;
      pieces.push({ index: g.index, text: g.text, voice: row.voice, size, stretch: row.stretch, x: x + lead, y: top, w: wpx, h: hpx, penX: -g.ink.left * size, penY: g.ink.up * size, row: ri });
      x += wpx + VOICES[row.voice].space * size;
    }
    w = Math.max(w, rowW + lead);
    y += (row.up + row.down * 0.6) * size + o.gap * shrink;
  });
  return { pieces, w, h: y - o.gap * shrink, rows: best!.rows.length };
}

/** Plain setting: one size, wrapped to a width, as a film's caption is set. */
export function paragraph(words: string[], voice: VoiceName, size: number, width: number, align: 'left' | 'center' | 'right', leading = 1.12, maxRows = 3): Block {
  const v = VOICES[voice];
  for (;;) {
    const rows: { index: number; text: string; adv: number }[][] = [[]];
    let x = 0;
    words.forEach((raw, index) => {
      const text = written(raw, voice);
      const adv = ink(text, voice, 'normal').advance * size;
      if (x && x + adv > width) { rows.push([]); x = 0; }
      rows[rows.length - 1].push({ index, text, adv });
      x += adv + v.space * size;
    });
    if (rows.length > maxRows && size > 14) { size *= 0.9; continue; }
    // An even rag: a last row of one short word pulls one down from the row above.
    const last = rows[rows.length - 1];
    if (rows.length > 1 && last.length === 1 && [...last[0].text].length < 9 && rows[rows.length - 2].length > 2) last.unshift(rows[rows.length - 2].pop()!);
    const capUp = ink(written('H', voice), voice, 'normal').up * size;
    const up = Math.max(capUp, ...words.map((w) => ink(written(w, voice), voice, 'normal').up * size));
    const widths = rows.map((r) => r.reduce((a, w) => a + w.adv, 0) + v.space * size * (r.length - 1));
    const W = Math.max(...widths);
    const pieces: Piece[] = [];
    rows.forEach((r, ri) => {
      let px = align === 'left' ? 0 : align === 'right' ? W - widths[ri] : (W - widths[ri]) / 2;
      const base = up + ri * size * leading;
      for (const w of r) {
        const k = ink(w.text, voice, 'normal');
        pieces.push({ index: w.index, text: w.text, voice, size, stretch: 'normal', x: px + k.left * size, y: base - k.up * size, w: (k.right - k.left) * size, h: (k.up + k.down) * size, penX: -k.left * size, penY: k.up * size, row: ri });
        px += w.adv + v.space * size;
      }
    });
    return { pieces, w: W, h: up + (rows.length - 1) * size * leading, rows: rows.length };
  }
}

/** The words of a line as they may be broken: by spaces, or by dictionary words where a script uses none. */
export function wordsOf(text: string): string[] {
  const out: string[] = [];
  for (const chunk of text.trim().split(/\s+/)) {
    if (/[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/.test(chunk) && [...chunk].length > 4 && 'Segmenter' in Intl) {
      const lang = /[\u3040-\u30ff]/.test(text) ? 'ja' : /[\u0e00-\u0e7f]/.test(chunk) ? 'th' : 'zh';
      let cur = '';
      for (const s of new Intl.Segmenter(lang, { granularity: 'word' }).segment(chunk)) {
        // Particles and marks stay with the word before them.
        // An opening bracket goes with the word after it.
        const opens = /^[\p{Ps}\p{Pi}]/u.test(s.segment), bare = !/[\p{L}\p{N}]/u.test(cur);
        const joins = bare || (!opens && (!s.isWordLike || /^[\u3040-\u309f]{1,2}$/.test(s.segment)));
        if (cur && !joins) { out.push(cur); cur = ''; }
        cur += s.segment;
      }
      if (cur) out.push(cur);
    } else if (chunk) out.push(chunk);
  }
  return out;
}
