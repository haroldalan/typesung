// Where a line stands. It is given one place when it comes in, and keeps it: the film may cut under
// it as often as it likes. Only a face that ends up beneath the words moves them, and only once.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/placing.test.ts).

/** Values over the picture, row by row, y down. */
export interface Grid { data: Float32Array; w: number; h: number }
export const grid = (w: number, h: number): Grid => ({ data: new Float32Array(w * h), w, h });

/** Mean of a grid over a box of the picture (0..1), each cell counted by how much of it is in the box. */
export function over(g: Grid, x: number, y: number, w: number, h: number): number {
  const ax = Math.max(0, x * g.w), bx = Math.min(g.w, (x + w) * g.w), ay = Math.max(0, y * g.h), by = Math.min(g.h, (y + h) * g.h);
  let sum = 0, all = 0;
  for (let j = Math.floor(ay); j < by; j++) for (let i = Math.floor(ax); i < bx; i++) {
    const part = (Math.min(bx, i + 1) - Math.max(ax, i)) * (Math.min(by, j + 1) - Math.max(ay, j));
    if (part > 0) { sum += g.data[j * g.w + i] * part; all += part; }
  }
  return all ? sum / all : 0;
}

/** What is known of the picture when a line looks for its place. */
export interface View {
  person: Grid;
  /** The faces found, one by one, as boxes of the picture. */
  faces: { x: number; y: number; w: number; h: number }[];
  /** Faces in this very shot: 1 where one was found, less where an outline only suggests a head. */
  face: Grid;
  /** Where this film has kept its faces lately: a place clear of these stays clear after the next cut. */
  usual: Grid;
  busy(x: number, y: number, w: number, h: number): number;
  /** Stage box to picture box, both y down; the picture's is 0..1. */
  toPicture(x: number, y: number, w: number, h: number): [number, number, number, number];
}

export interface WordBox { x: number; y: number; w: number; h: number; letters: number }
/** One way to set the line. */
export interface Layout { words: WordBox[]; w: number; h: number; note: { w: number; h: number; gap: number } | null; /** Along the foot, in front of everybody: for a frame with no room in it. */ foot: boolean; scales: number[] }
export interface Spot { layout: number; scale: number; x: number; y: number; /** The people in the picture stand in front of the line. */ behind: boolean; score: number }

/** Share of the line that lies on faces. */
export function onFaces(v: View, words: WordBox[], x: number, y: number, k: number, g: Grid = v.face): number {
  let on = 0, all = 0;
  for (const p of words) { const a = p.w * p.h; on += over(g, ...v.toPicture(x + p.x * k, y + p.y * k, p.w * k, p.h * k)) * a; all += a; }
  return all ? on / all : 0;
}

/** How much of a face the line hides: the share of the one it hides most. A wide line can lie almost wholly beside a face and still take all of it. Faces far off in a crowd count for less, or not at all. */
export function hides(v: View, words: WordBox[], x: number, y: number, k: number): number {
  if (!v.faces.length) return 0;
  const boxes = words.map((p) => v.toPicture(x + p.x * k, y + p.y * k, p.w * k, p.h * k));
  let most = 0;
  for (const f of v.faces) {
    let on = 0;
    for (const [bx, by, bw, bh] of boxes) on += Math.max(0, Math.min(f.x + f.w, bx + bw) - Math.max(f.x, bx)) * Math.max(0, Math.min(f.y + f.h, by + bh) - Math.max(f.y, by));
    most = Math.max(most, Math.min(1, on / (f.w * f.h)) * Math.min(1, Math.max(0, (f.h - 0.04) / 0.06)));
  }
  return most;
}
/** How much of a face may be hidden before the line has to go. */
export const HIDDEN = 0.3;
/** How far a line is in a face's way, on the scale of ON_FACE: by what of the line lies on faces, or what of a face lies under the line, whichever is worse. Somebody it stands behind is not hidden by it. */
export const inTheWay = (v: View, words: WordBox[], x: number, y: number, k: number, behind: boolean): number =>
  Math.max(onFaces(v, words, x, y, k), behind ? 0 : (hides(v, words, x, y, k) * ON_FACE) / HIDDEN);

/** Letters of a word that somebody standing in front of it would hide. */
export function lettersLost(v: View, p: WordBox, x: number, y: number, k: number): number {
  let lost = 0;
  const step = p.w / p.letters;
  for (let i = 0; i < p.letters; i++) if (over(v.person, ...v.toPicture(x + (p.x + i * step) * k, y + p.y * k, step * k, p.h * k)) > 0.45) lost++;
  return lost;
}

/** Could the whole line still be read from behind the people? A long word may lose a letter; a short one none. */
export function readable(v: View, words: WordBox[], x: number, y: number, k: number): boolean {
  let lost = 0, all = 0;
  for (const p of words) {
    const n = lettersLost(v, p, x, y, k);
    if (n > Math.floor(p.letters / 6)) return false;
    lost += n; all += p.letters;
  }
  return lost <= all * 0.08;
}

export interface Ask {
  W: number; H: number;
  layouts: Layout[];
  /** Left edges and middle heights to try, for a block of width w. */
  xs(w: number, l: Layout): number[];
  mids(l: Layout): number[];
  /** The least space above and below. */
  top: number; foot: number;
  /** May stand behind the people, and they are known well enough for it. */
  mayStandBehind: boolean;
  /** Where the line before stood: the next one comes in at the same place unless there is a reason not to. */
  before: { x: number; mid: number } | null;
  /** How much that counts: verses follow one another as one text, a large line goes where the picture has room for it. */
  loyal: number;
  /** How much it is worth to stand close to people rather than at the edge of the picture; 0: not tried. */
  hug: number;
  /** The least space at either side: words stay on the film, and off the black beside it. */
  edge: number;
  /** How much the first of the heights is preferred to the next. */
  order: number;
  /** How much a restless background counts against a place. */
  calm: number;
}

export function score(v: View, a: Ask, l: Layout, k: number, x: number, y: number): { score: number; behind: boolean } {
  const { W, H } = a, w = l.w * k, h = l.h * k;
  const face = onFaces(v, l.words, x, y, k), usual = onFaces(v, l.words, x, y, k, v.usual), coat = onFaces(v, l.words, x, y, k, v.person);
  const behind = a.mayStandBehind && !l.foot && readable(v, l.words, x, y, k);
  let s = -face * (behind ? 1 : 8) - usual * 4 - (behind ? 0 : hides(v, l.words, x, y, k) * 3);
  // Tucked behind somebody and still legible is the best a line can do; across their coat is not good.
  s += behind ? Math.min(0.2 + a.hug, coat * 4) : -coat * 1.4;
  s -= (1 - k) * 1.2 + (l.foot ? 0.55 : 0);
  s -= v.busy(...v.toPicture(x, y, w, h)) * a.calm;
  if (l.note) s -= over(v.face, ...v.toPicture(x, y + h + l.note.gap, l.note.w, l.note.h)) * 2;
  if (a.before) {
    const side = (c: number) => (c < W * 0.4 ? 0 : c > W * 0.6 ? 2 : 1);
    if (side(x + w / 2) === side(a.before.x)) s += 0.6 * a.loyal;
    s -= Math.min(0.6, (Math.abs(y + h / 2 - a.before.mid) / H) * 2) * a.loyal;
  }
  return { score: s, behind };
}

/** Left edges that put a block of this size right up against the people in the picture, on either side of them. */
export function beside(v: View, a: Ask, w: number, h: number): number[] {
  const g = v.person, y = (a.H - h) / 2, [, gy, , gh] = v.toPicture(0, y, a.W, h);
  let from = Infinity, to = -Infinity;
  for (let i = 0; i < g.w; i++) if (over(g, i / g.w, gy, 1 / g.w, gh) > 0.35) { from = Math.min(from, i / g.w); to = Math.max(to, (i + 1) / g.w); }
  if (from > to) return [];
  const [x0, , width] = v.toPicture(0, 0, a.W, a.H), left = ((from - x0) / width) * a.W, right = ((to - x0) / width) * a.W, tuck = w * 0.02;
  return [left - w + tuck, right - tuck].filter((x) => x >= a.edge && x + w <= a.W - a.edge);
}

export function choose(v: View, a: Ask): Spot {
  let best: Spot | null = null;
  a.layouts.forEach((l, layout) => {
    for (const scale of l.scales) {
      const w = l.w * scale, h = l.h * scale, note = l.note ? l.note.gap + l.note.h : 0;
      // Beside somebody as well as at the margins: close up against them, the last letters just behind a shoulder.
      const margins = a.xs(w, l), sides = a.hug && !l.foot ? beside(v, a, w, h) : [];
      [...margins, ...sides].forEach((x, xi) => a.mids(l).forEach((mid, mi) => {
        const y = Math.max(a.top, Math.min(a.H - a.foot - h - note, mid * a.H - (h + note) / 2));
        const got = score(v, a, l, scale, x, y);
        // The first of each list is where the look would have it.
        const s = got.score - Math.min(xi, margins.length) * 0.04 + (xi >= margins.length ? a.hug : 0) - mi * a.order - (l.foot ? 0 : layout * 0.15);
        if (!best || s > best.score) best = { layout, scale, x, y, behind: got.behind, score: s };
      }));
    }
  });
  return best!;
}

/** How much of a line may lie on a face before it has to go. */
export const ON_FACE = 0.2;
/** Seconds after a cut, or after a line comes in, that still count as that moment: a face is found a few frames after it is first seen. */
export const JUST_CUT = 0.35;
/** Must a line that is up move? `cut`: the film has just cut; `since`: seconds the face has been there. */
export function mustMove(o: { onFace: number; moved: boolean; left: number; cut: boolean; since: number }): boolean {
  if (o.moved || o.onFace <= ON_FACE) return false;
  // On a cut everything changes at once and the move is hardly seen; within a shot only for good reason.
  if (o.cut) return o.left > 0.9;
  // A face mostly hidden can't wait as long as one just touched.
  return o.onFace > ON_FACE * 2.5 ? o.since > 0.3 && o.left > 1 : o.since > 0.6 && o.left > 1.5;
}
/** The same line, same setting, same size, somewhere else; set another way only if that gets it off the face and nothing else does; null if nowhere is clearly better. */
export function elsewhere(v: View, a: Ask, now: Spot): Spot | null {
  const l = a.layouts[now.layout];
  const stay = inTheWay(v, l.words, now.x, now.y, now.scale, now.behind);
  const near = { ...a, loyal: 1, before: { x: now.x + (l.w * now.scale) / 2, mid: now.y + (l.h * now.scale) / 2 } };
  const better = (to: Spot, words: WordBox[]) => { const there = inTheWay(v, words, to.x, to.y, to.scale, to.behind); return there < Math.min(stay * 0.6, stay - 0.1) ? there : null; };
  const to = choose(v, { ...near, layouts: [{ ...l, scales: [now.scale] }] }), same = better(to, l.words);
  if (same !== null && same <= ON_FACE) return { ...to, layout: now.layout };
  const others = a.layouts.map((o, layout) => ({ o, layout })).filter(({ layout }) => layout !== now.layout);
  if (others.length) {
    const other = choose(v, { ...near, layouts: others.map(({ o }) => o) }), { o, layout } = others[other.layout], clear = better(other, o.words);
    if (clear !== null && clear <= ON_FACE) return { ...other, layout };
  }
  return same !== null ? { ...to, layout: now.layout } : null;
}
