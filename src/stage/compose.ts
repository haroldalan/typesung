// Sets a card into a shot. The type is made for the room the picture leaves: beside somebody and just behind their
// shoulder, on both sides of them, above their head, or right across the frame behind them all. Every way of
// breaking the words is tried in every place that is free, and the best one stands.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/compose.test.ts).
import { over, type Grid } from './grid';

/** A word as it will be set, at capitals' height 1: where its ink is around its pen. */
export interface Type { left: number; right: number; up: number; down: number; /** Letters in it. */ n: number; light: boolean; key: boolean; /** Size against the card's. */ rel: number; /** The space after it. */ space: number }
/** Where it stands: pen, baseline, and size (px of capitals' height, times its own). */
export interface Put { x: number; y: number; k: number }
export interface Rect { x: number; y: number; w: number; h: number }
/** A group of words that stand together; a card has two where somebody stands between them. */
export interface Part extends Rect { from: number; to: number; align: 'left' | 'right' | 'center' }
export interface Setting { puts: Put[]; parts: Part[]; size: number; behind: boolean; how: 'stack' | 'flank' | 'span' | 'foot' | 'above'; score: number; /** What it is worth before anybody stands in the way: its size, and the kind of place it is. */ base: number; /** Share of the letters somebody stands in front of. */ lost: number }

export interface Shot {
  person: Grid; faces: Rect[]; usual: Grid;
  /** Heads known only from an outline. */
  heads?: Rect[];
  busy(x: number, y: number, w: number, h: number): number;
  /** Stage px to the picture's 0..1. */
  toPicture(x: number, y: number, w: number, h: number): [number, number, number, number];
}
export interface Want {
  W: number; H: number;
  /** The part of the stage that is picture, without black bars. */
  frame: Rect;
  words: Type[];
  /** Tallest capitals, and the least that will do, px. */
  tall: number; least: number;
  lead: number; hang: boolean; step: boolean;
  /** The outline of the people is known well enough to stand behind them. */
  mayHide: boolean;
  /** The listener would have nobody in front of the words, nor the words on anybody: they keep to what is free of people. */
  clear?: boolean;
  loud: boolean;
  /** Well known by now: some of it may be hidden. */
  known: boolean;
  /** One of the song's great moments: across the frame and behind everybody, if it can be. */
  great?: boolean;
  /** Room kept beneath for the other writing, px. */
  beneath: number;
  /** The card before, in the same shot. */
  before: { x: number; y: number } | null;
  /** 0..1, the song's own: breaks ties. */
  whim: number;
  /** No film: the words are the picture. */
  alone?: boolean;
}

interface Stack { puts: Put[]; w: number; h: number; size: number; cost: number; rows: number }

interface Way { lead: number; hang: boolean; align: 'left' | 'right' | 'center'; step: boolean; maxRows?: number; /** No word is set smaller than this, px. */ floor?: number }
/** Rows of words in a box, none too small to read: where the room is narrow, the small words give up less of their size than the rest. */
export function stack(words: Type[], w: number, h: number, tall: number, o: Way): Stack | null {
  const st = rowsOf(words, w, h, tall, o), least = o.floor ?? 0;
  if (!st || !words.some((t) => t.rel < 1 && t.rel * st.size < least)) return st;
  return rowsOf(words.map((t) => (t.rel < 1 ? { ...t, rel: Math.max(t.rel, Math.min(1, least / st.size)) } : t)), w, h, tall, o);
}
/** The largest they go, every way of breaking them tried. */
function rowsOf(words: Type[], w: number, h: number, tall: number, o: Way): Stack | null {
  const n = words.length;
  let best: (Stack & { value: number }) | null = null;
  for (let mask = 0; mask < 1 << Math.min(10, n - 1); mask++) {
    const rows: number[][] = [[]];
    for (let i = 0; i < n; i++) { rows[rows.length - 1].push(i); if (i < n - 1 && mask & (1 << i)) rows.push([]); }
    if (rows.length > (o.maxRows ?? 4)) continue;
    const line = rows.map((r) => {
      let x = 0; const xs: number[] = [];
      r.forEach((i, k) => { const t = words[i]; if (k) { const p = words[r[k - 1]]; x += (Math.min(p.space * p.rel, t.space * t.rel) + Math.max(p.space * p.rel, t.space * t.rel)) / 2; } xs.push(x - t.left * t.rel); x += (t.right - t.left) * t.rel; });
      return { xs, w: x, up: Math.max(...r.map((i) => words[i].up * words[i].rel)), down: Math.max(...r.map((i) => words[i].down * words[i].rel)) };
    });
    // From baseline to baseline: tails and tops may share the space between two rows, but not touch.
    const ys: number[] = []; let y = 0;
    line.forEach((l, i) => { y += i ? Math.max(l.up + o.lead, line[i - 1].down * 0.9 + l.up + o.lead * 0.35) : l.up; ys.push(y); });
    const wide = Math.max(...line.map((l) => l.w)), high = y + line[line.length - 1].down * 0.8;
    const size = Math.min(w / wide, h / high, tall / Math.max(1, ...words.map((t) => t.rel * 0.72)));
    let cost = 0;
    rows.forEach((r, i) => {
      const last = words[r[r.length - 1]];
      if (i < rows.length - 1 && last.light && r.length > 1) cost += 0.22;
      if (r.every((j) => words[j].light) && n > r.length) cost += 0.06;
      // Rows of one width look like a sign; of wild widths, like an accident.
      cost += 0.16 * Math.max(0, 0.42 - line[i].w / wide);
    });
    const value = Math.log2(size) - cost;
    if (!best || value > best.value) {
      const puts: Put[] = [];
      rows.forEach((r, i) => {
        const free = wide - line[i].w, lean = o.step && rows.length > 1 ? (o.align === 'right' ? 1 - i / (rows.length - 1) : i / (rows.length - 1)) : o.align === 'left' ? 0 : o.align === 'right' ? 1 : 0.5;
        r.forEach((j, k) => { const t = words[j], raise = o.hang && t.rel < 0.7 ? line[i].up - t.up * t.rel : 0; puts[j] = { x: (free * lean + line[i].xs[k]) * size, y: (ys[i] - raise) * size, k: t.rel * size }; });
      });
      best = { puts, w: wide * size, h: high * size, size, cost, rows: rows.length, value };
    }
  }
  return best;
}

export const inkOf = (t: Type, p: Put): Rect => ({ x: p.x + t.left * p.k, y: p.y - t.up * p.k, w: (t.right - t.left) * p.k, h: (t.up + t.down) * p.k });

/** The share of each word that somebody stands in front of. */
function hidden(s: Shot, t: Type, r: Rect): number {
  let lost = 0; const step = r.w / t.n;
  for (let i = 0; i < t.n; i++) { const c = over(s.person, ...s.toPicture(r.x + i * step, r.y + r.h * 0.08, step, r.h * 0.84)); lost += c > 0.7 ? 1 : c > 0.35 ? 0.55 : 0; }
  return lost / t.n;
}
/** How much of the face hidden most lies under these boxes. Faces far off in a crowd count for less. */
export function onFace(s: Shot, boxes: Rect[], grow = 0): number {
  let most = 0;
  const at = boxes.map((b) => s.toPicture(b.x, b.y, b.w, b.h));
  for (const f of s.faces) {
    const x = f.x - f.w * (0.05 + grow), y = f.y - f.h * (0.3 + grow), w = f.w * (1.1 + 2 * grow), h = f.h * (1.35 + 2 * grow);
    let on = 0;
    for (const [bx, by, bw, bh] of at) on += Math.max(0, Math.min(x + w, bx + bw) - Math.max(x, bx)) * Math.max(0, Math.min(y + h, by + bh) - Math.max(y, by));
    most = Math.max(most, Math.min(1, on / (w * h)) * Math.min(1, Math.max(0, (f.h - 0.02) / 0.045)));
  }
  return most;
}
/** The same for the heads told from outlines, which may be a raised hand. */
export function onHead(s: Shot, boxes: Rect[]): number {
  let most = 0;
  for (const f of s.heads ?? []) {
    if (f.h < 0.05) continue;
    let on = 0;
    for (const b of boxes) { const [bx, by, bw, bh] = s.toPicture(b.x, b.y, b.w, b.h); on += Math.max(0, Math.min(f.x + f.w, bx + bw) - Math.max(f.x, bx)) * Math.max(0, Math.min(f.y + f.h, by + bh) - Math.max(f.y, by)); }
    // Of a face as big as the frame, an eye is enough.
    most = Math.max(most, Math.min(1, on / Math.min(0.06, f.w * f.h)));
  }
  return most;
}
export const union = (r: Rect[]): Rect => { const x = Math.min(...r.map((b) => b.x)), y = Math.min(...r.map((b) => b.y)); return { x, y, w: Math.max(...r.map((b) => b.x + b.w)) - x, h: Math.max(...r.map((b) => b.y + b.h)) - y }; };
const move = (p: Put[], x: number, y: number): Put[] => p.map((q) => ({ x: q.x + x, y: q.y + y, k: q.k }));

/** Share of these boxes that somebody stands in. */
export const onBody = (s: Shot, boxes: Rect[]) => boxes.reduce((n, b) => n + over(s.person, ...s.toPicture(b.x, b.y, b.w, b.h)) * b.w * b.h, 0) / Math.max(1, boxes.reduce((n, b) => n + b.w * b.h, 0));

/** How much of a face these boxes would lie on though they stand behind the people: what the outline has missed of it. */
export function onBare(s: Shot, boxes: Rect[]): number {
  let most = 0;
  for (const f of s.faces) {
    // The corners of a turned face are the wall behind it.
    const x = f.x + f.w * 0.1, y = f.y + f.h * 0.05, w = f.w * 0.8, h = f.h * 0.9;
    let on = 0;
    for (const b of boxes) {
      const [bx, by, bw, bh] = s.toPicture(b.x, b.y, b.w, b.h), l = Math.max(x, bx), t = Math.max(y, by), r = Math.min(x + w, bx + bw), d = Math.min(y + h, by + bh);
      if (r > l && d > t) on += (r - l) * (d - t) * (1 - over(s.person, l, t, r - l, d - t));
    }
    most = Math.max(most, Math.min(1, on / (w * h)) * Math.min(1, Math.max(0, (f.h - 0.02) / 0.045)));
  }
  return most;
}

/** How good a card is where it stands. */
export function judge(s: Shot, a: Want, puts: Put[], opts: { front?: boolean; far?: boolean } = {}): { score: number; behind: boolean; lost: number; /** Of the word that lost most, and says something. */ worst: number } {
  const boxes = puts.map((p, i) => inkOf(a.words[i], p)), letters = a.words.reduce((n, t) => n + t.n, 0);
  let lost = 0, worst = 0;
  const each = a.words.map((t, i) => hidden(s, t, boxes[i]));
  each.forEach((h, i) => { const t = a.words[i]; lost += (h * t.n) / letters; const w = t.light && a.words.length > 2 ? h * 0.8 : h; if (w > worst) worst = w; });
  // A word may lose its end behind a shoulder, not its middle and not most of itself.
  // A great moment is there to be read: it loses the tip of a letter, or stands in front.
  const most = a.great ? 0.16 : a.known ? 0.42 : 0.3;
  const behind = a.mayHide && !opts.front && worst <= most && lost <= (a.great ? 0.08 : a.known ? 0.3 : 0.2) && onBare(s, boxes) < 0.05;
  const all = union(boxes);
  let score = 0;
  // Somebody walks about: where they usually are is where they soon will be.
  const soon = over(s.usual, ...s.toPicture(all.x, all.y, all.w, all.h));
  if (behind) score += (lost > 0.015 ? 0.42 - lost * 1.7 : 0) - Math.max(0, soon - lost - 0.15) * 0.8;
  else {
    score -= onBody(s, boxes) * (a.clear ? 5 : 1.5) + (a.clear ? Math.max(0, Math.max(...boxes.map((b) => onBody(s, [b]))) - 0.04) * 2.5 : 0) + onFace(s, boxes, 0.08) * 14 + onHead(s, boxes) * 4;
    score -= Math.max(0, soon - 0.12) * 1.2;
    // As large as that, it stays off every face.
    if (a.great && onFace(s, boxes) > 0.02) score -= 3;
  }
  score -= s.busy(...s.toPicture(all.x, all.y, all.w, all.h)) * 1.1;
  if (a.before && !opts.far) score -= 0.22 * Math.min(1, Math.hypot(all.x + all.w / 2 - a.before.x, all.y + all.h / 2 - a.before.y) / a.H);
  return { score, behind, lost, worst };
}

export interface Standing {
  behind: boolean; /** The outline may be trusted to hide them. */ mayHide: boolean;
  /** Shares of the words: hidden; of the one hidden most; on a face; on one the outline has missed; on a head; on a body, now and when they were set. */
  lost: number; worst: number; face: number; bare: number; head: number; body: number; stood: number; /** A face is close by. */ near: boolean;
}
/** Words that stood well when they were set, and no longer do. `fresh`: the shot has only just begun, and they may still be set anew for little. */
export function amiss(s: Standing, fresh: boolean): boolean {
  if (s.behind) return s.lost > (fresh ? 0.24 : 0.3) || s.worst > (fresh ? 0.36 : 0.46) || s.bare > (fresh ? 0.05 : 0.1) || (!s.mayHide && (s.face > (fresh ? 0.03 : 0.08) || (fresh && s.head > 0.15)));
  return s.face > (fresh ? 0.03 : 0.08) || s.body > s.stood + (fresh ? 0.12 : 0.3);
}
/** A line parted round somebody, before word `at`, with nobody there any more: two loose ends. */
export function loose(s: Shot, boxes: Rect[], at: number): boolean {
  if (at < 1 || at >= boxes.length) return false;
  const a = union(boxes.slice(0, at)), b = union(boxes.slice(at)), x = a.x + a.w, y = Math.min(a.y, b.y), gap = { x, y, w: b.x - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  return gap.w > 0 && onBody(s, [gap]) < 0.12 && onFace(s, [gap]) < 0.1;
}
/** What is done about it within a shot, after so many seconds of it. Words that are up are never moved: a line that jumps is worse than a word hidden
 *  for a moment by somebody passing. They wait; step in front of them, once, if it is not a face they would cover; and if that can't be done, end. */
export function remedy(s: Standing, bad: number, stepped: boolean): 'stay' | 'front' | 'part' {
  const face = s.behind && s.mayHide ? s.bare > 0.1 : s.face > 0.08, grave = face || s.lost > 0.45;
  if (s.behind && !stepped && !s.near && s.head < 0.1) return bad > 0.35 ? 'front' : 'stay';
  return bad > (grave ? 0.5 : 1.2) ? 'part' : 'stay';
}

/** The free stretches of the frame, left to right: columns nobody stands in, px. */
export function gaps(s: Shot, f: Rect, some = 0.3): { from: number; to: number; leftOf: boolean; rightOf: boolean }[] {
  const N = 48, taken: boolean[] = [];
  for (let i = 0; i < N; i++) taken.push(over(s.person, ...s.toPicture(f.x + (i * f.w) / N, f.y + f.h * 0.18, f.w / N, f.h * 0.6)) > some);
  const out: { from: number; to: number; leftOf: boolean; rightOf: boolean }[] = [];
  for (let i = 0; i < N; i++) {
    if (taken[i]) continue;
    let j = i; while (j < N && !taken[j]) j++;
    out.push({ from: f.x + (i * f.w) / N, to: f.x + (j * f.w) / N, leftOf: j < N, rightOf: i > 0 });
    i = j;
  }
  return out;
}

/** The best place for now, by what is seen now. */
export const compose = (s: Shot, a: Want): Setting => settings(s, a).reduce((b, t) => (t.score > b.score ? t : b));
/** Every way of setting the words into the shot. */
export function settings(s: Shot, a: Want): Setting[] {
  const f = a.frame, mx = Math.max(f.w * 0.045, (f.w - f.h * 2.3) / 2), my = f.h * 0.09, tries: Setting[] = [];
  const safe: Rect = { x: f.x + mx, y: f.y + my, w: f.w - 2 * mx, h: f.h - 2 * my - a.beneath };
  const free = a.clear ? [...gaps(s, f, 0.08), ...gaps(s, f)] : gaps(s, f), someone = free.length === 0 || free.some((g) => g.leftOf || g.rightOf);
  /** Bigger is better, up to a point, and too small is no good at all. */
  const size = (k: number) => 0.62 * Math.min(0, Math.log2(k / a.tall)) - (k < a.least ? 2.2 * Math.log2(a.least / k) : 0);
  const add = (puts: Put[], parts: Part[], k: number, how: Setting['how'], bonus: number, o: { front?: boolean; far?: boolean } = {}) => {
    const j = judge(s, a, puts, o), base = size(k) + bonus;
    tries.push({ puts, parts, size: k, how, behind: j.behind, lost: j.lost, score: j.score + base, base });
  };
  const whole = (st: Stack, x: number, y: number, align: Part['align']): [Put[], Part[]] => [move(st.puts, x, y), [{ x, y, w: st.w, h: st.h, from: 0, to: a.words.length, align }]];
  const floor = f.h * 0.036;
  const heights = a.loud ? [0.5, 0.4, 0.62, 0.28, 0.78] : [0.58, 0.46, 0.7, 0.32, 0.8];
  const set = (w: number, h: number, align: Part['align'], tall = a.tall, maxRows = a.beneath ? 2 : undefined) => stack(a.words, w, h, tall, { lead: a.lead, hang: a.hang, align, step: a.step, maxRows, floor });

  if (a.alone) {
    const st = set(f.w * 0.8, f.h * 0.62, 'center', a.tall * 1.15)!;
    const [puts, parts] = whole(st, f.x + (f.w - st.w) / 2, f.y + (f.h - st.h - a.beneath) / 2, 'center');
    return [{ puts, parts, size: st.size, behind: false, how: 'stack', score: 0, base: 0, lost: 0 }];
  }

  // Beside somebody: as large as the room there, the end of it just behind them.
  for (const g of free) {
    const reach = a.mayHide ? Math.min(f.w * 0.055, (g.to - g.from) * 0.2) : -f.w * 0.012;
    const x0 = Math.max(safe.x, g.from - (g.rightOf ? reach : 0)), x1 = Math.min(safe.x + safe.w, g.to + (g.leftOf ? reach : 0)), w = x1 - x0;
    if (w < f.w * 0.16) continue;
    for (const align of ['left', 'right'] as const) for (const share of a.clear ? [1, 0.78, 0.55] : [1, 0.78]) {
      const st = set(w * share * (someone ? 1 : 0.62), safe.h * 0.82, align);
      if (!st) continue;
      // Up against them, or out by the edge of the frame.
      const xs = g.leftOf && g.rightOf ? [x0 + (w - st.w) / 2] : g.leftOf ? [x1 - st.w, x0] : g.rightOf ? [x0, x1 - st.w] : [x0 + w * 0.04, x1 - st.w - w * 0.04, x0 + (w - st.w) / 2];
      xs.forEach((x, xi) => heights.forEach((mid, mi) => {
        const y = Math.max(safe.y, Math.min(safe.y + safe.h - st.h, f.y + mid * f.h - (st.h + a.beneath) / 2)), [puts, parts] = whole(st, x, y, align);
        add(puts, parts, st.size, 'stack', -xi * 0.07 - mi * 0.05 - (align === (a.whim < 0.5 ? 'left' : 'right') ? 0 : 0.05));
      }));
    }
  }

  // On both sides of them, one sentence read past whoever is in the middle.
  const l = free.find((g) => g.leftOf && !g.rightOf), r = [...free].reverse().find((g) => g.rightOf && !g.leftOf);
  if (l && r && l !== r && a.words.length > 1) {
    const reach = a.mayHide ? f.w * 0.03 : -f.w * 0.012, lw = l.to + reach - safe.x, rw = safe.x + safe.w - r.from + reach;
    if (Math.min(lw, rw) > f.w * 0.15) for (let k = 1; k < a.words.length; k++) for (const rows of [1, 2]) {
      const opts = { lead: a.lead, hang: a.hang, step: false, maxRows: rows, floor };
      let A = stack(a.words.slice(0, k), lw, safe.h * 0.6, a.tall, { ...opts, align: 'right' }), B = stack(a.words.slice(k), rw, safe.h * 0.6, a.tall, { ...opts, align: 'left' });
      if (!A || !B) continue;
      const size = Math.min(A.size, B.size);
      A = stack(a.words.slice(0, k), lw, safe.h, size * Math.max(1, ...a.words.slice(0, k).map((t) => t.rel * 0.72)), { ...opts, align: 'right' })!; B = stack(a.words.slice(k), rw, safe.h, size * Math.max(1, ...a.words.slice(k).map((t) => t.rel * 0.72)), { ...opts, align: 'left' })!;
      // Read across: the right side begins on the line the left one ends on, however many rows they have.
      const la = A.puts[A.puts.length - 1].y, lb = B.puts[0].y, drop = la - lb;
      const top = Math.min(0, drop), high = Math.max(A.h, B.h + drop) - top;
      if (high + a.beneath > safe.h) continue;
      for (const [mi, mid] of heights.entries()) {
        const y = Math.max(safe.y, Math.min(safe.y + safe.h - high, f.y + mid * f.h - (high + a.beneath) / 2)) - top, ax = l.to + reach - A.w, bx = r.from - reach;
        add([...move(A.puts, ax, y), ...move(B.puts, bx, y + drop)], [{ x: ax, y, w: A.w, h: A.h, from: 0, to: k, align: 'right' }, { x: bx, y: y + drop, w: B.w, h: B.h, from: k, to: a.words.length, align: 'left' }],
          Math.min(A.size, B.size), 'flank', 0.2 - mi * 0.05 - (a.words[k - 1].light ? 0.12 : 0) - Math.abs(k / a.words.length - 0.5) * 0.25, { far: true });
      }
    }
  }

  // Right across the frame, behind everybody; or where nobody is.
  // A great moment is looked for in more places, and a little smaller, before it is given up.
  if (a.mayHide || a.clear) for (const maxRows of [1, 2]) for (const part of a.great ? [1, 0.8, 0.64] : [1]) {
    const st = set(safe.w * part, safe.h * 0.9, a.step ? 'left' : 'center', a.tall * (a.loud ? 1.3 : 1), maxRows);
    if (st) for (const [mi, mid] of (a.great ? [0.42, 0.55, 0.3, 0.68, 0.2, 0.82] : [0.42, 0.55, 0.3, 0.68]).entries()) for (const x of part < 1 ? [0.5, 0, 1] : [0.5]) {
      const y = Math.max(safe.y, Math.min(safe.y + safe.h - st.h, f.y + mid * f.h - (st.h + a.beneath) / 2)), [puts, parts] = whole(st, safe.x + (safe.w - st.w) * x, y, 'center');
      add(puts, parts, st.size, 'span', (a.great ? 0.24 : a.loud ? 0.12 : -0.1) - mi * 0.05);
    }
  }

  // Above their heads, or along the foot in front of them: a frame full of people has no other room.
  const high = set(safe.w * 0.86, f.h * 0.3, 'center', a.tall * 0.8, 2);
  if (high && someone) { const [puts, parts] = whole(high, f.x + (f.w - high.w) / 2, safe.y, 'center'); add(puts, parts, high.size, 'above', -0.25); }
  const low = set(safe.w * 0.86, f.h * 0.27, 'center', Math.max(a.least, a.tall * 0.5), 2);
  if (low) for (const x of [0.5, 0, 1]) { const [puts, parts] = whole(low, safe.x + (safe.w - low.w) * x, safe.y + safe.h - low.h, 'center'); add(puts, parts, low.size, 'foot', -0.42 - (x === 0.5 ? 0 : 0.06), { front: true }); }

  // Under the chin of a face that fills the frame: one small row, and nothing else on it.
  const row = set(safe.w * 0.9, f.h * 0.085, 'center', a.tall, 1);
  if (row) for (const x of [0.5, 0, 1]) { const [puts, parts] = whole(row, safe.x + (safe.w - row.w) * x, f.y + f.h * 0.95 - a.beneath - row.h, 'center'); add(puts, parts, row.size, 'foot', -0.5 - (x === 0.5 ? 0 : 0.06), { front: true }); }

  return tries;
}
