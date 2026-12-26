// The picture as a coarse map: what is where, in cells.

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

export interface Box { x: number; y: number; w: number; h: number }
/** Where the heads of the figures in a mask must be, in shares of the picture: the tops of its outline, each as wide as it is just below. A figure the frame cuts off has none to show. */
export function headsOf(g: Grid): Box[] {
  const { data: d, w: W, h: H } = g, tops: number[] = [], out: Box[] = [], on = (x: number, y: number) => x >= 0 && x < W && y < H && d[y * W + x] >= 0.5;
  for (let x = 0; x < W; x++) { let y = 0; while (y < H && !(on(x, y) && on(x, y + 1) && on(x, y + 2))) y++; tops.push(y); }
  for (let x = 0; x < W; x++) {
    const y = tops[x];
    if (y < 1 || y > H - 5) continue;
    // A top: the ground falls away on both sides before it rises again.
    let a = x, b = x;
    while (b + 1 < W && tops[b + 1] === y) b++;
    const falls = (from: number, by: number) => { for (let i = from + by; i >= 0 && i < W; i += by) { if (tops[i] < y) return false; if (tops[i] >= y + 2) return true; } return true; };
    if (falls(a, -1) && falls(b, 1)) {
      const mid = (a + b) >> 1;
      let wide = 0, left = mid, deep = 1;
      for (; deep < H - y; deep++) {
        let l = mid, r = mid; if (!on(mid, y + deep)) break;
        while (on(l - 1, y + deep)) l--; while (on(r + 1, y + deep)) r++;
        wide = r - l + 1; left = l;
        if (deep >= wide * 0.6) break;
      }
      // Wider than any head: a back, a crowd grown together, or a hand before the lens.
      if (wide >= 2 && wide <= W * 0.34) out.push({ x: left / W, y: y / H, w: wide / W, h: Math.min(H - y, Math.max(2, wide * 1.25)) / H });
    }
    x = b;
  }
  return out;
}

/** Has the finder of people lost somebody who is still there? From one frame to the next nobody shrinks to half, or leaves their face behind. */
export function dropped(before: Grid, now: Grid, faces: Box[]): boolean {
  const all = (g: Grid) => over(g, 0, 0, 1, 1), was = all(before);
  return (was > 0.06 && all(now) < was * 0.6) || faces.some((f) => over(before, f.x, f.y, f.w, f.h) > 0.7 && over(now, f.x, f.y, f.w, f.h) < 0.45);
}

/** How alike two pictures are, whatever their brightness: 1 the same, about 0 for two shots that have nothing to do with each other. */
export function alike(a: Float32Array, b: Float32Array): number {
  const n = a.length; let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return ab / Math.max(1e-9, Math.sqrt(aa * bb));
}

/** Has the film cut to another shot? `diff`: how much brighter or darker its parts became, `was`: the same for the frame before,
 *  `same`: how alike the two pictures are, `sure`: how much of the picture could be followed from one to the other.
 *  A flash changes everything and stays alike. A pan is as unlike from frame to frame, but not all at once. Two dark shots differ by little. */
export function anotherShot(diff: number, was: number, same: number, sure: number): boolean {
  if (same > 0.93) return false;
  if (diff > 0.13 || (diff > 0.055 && sure < 0.25)) return true;
  if (diff < 2.5 * Math.max(was, 0.01)) return false;
  return (diff > 0.07 && same < 0.6) || (diff > 0.1 && same < 0.85 && sure < 0.7) || (diff > 0.04 && same < 0.5 && sure < 0.75);
}

/** How much brighter a dark picture has to be made for the finders of people and faces, who learnt from photographs taken in daylight. */
export function lifting(light: Float32Array): number {
  // Black bars say nothing of the picture, and a lamp in it little.
  const lit = Array.from(light).filter((l) => l > 0.012).sort((a, b) => a - b);
  return lit.length < light.length * 0.1 ? 1 : Math.max(1, Math.min(2.4, 0.38 / lit[Math.floor(lit.length * 0.8)]));
}

/** Where a picture of this shape lies in a frame of 16 by 9 without being squeezed: x, y, width, height, 0..1. */
export function boxed(shape: number): [number, number, number, number] {
  const k = shape / (16 / 9), w = Math.min(1, k), h = Math.min(1, 1 / k);
  return [(1 - w) / 2, (1 - h) / 2, w, h];
}

/** The parts of a film the finders look at, one after the other. They know pictures of 16 by 9: a wider film is not squeezed into one
 *  but seen in two, its left and its right, and its black `bars` not at all. `shape`: width by height, bars and all. */
export function looksAt(shape: number, bars: number): Box[] {
  const h = 1 - 2 * bars, w = (16 / 9) * (h / shape);
  return w < 0.94 && w > 0.5 ? [{ x: 0, y: bars, w, h }, { x: 1 - w, y: bars, w, h }] : [{ x: 0, y: bars, w: 1, h }];
}

/** Its left and its right from nearer by, where faces across a street are large enough to be found. */
export function nearer(shape: number, bars: number): Box[] {
  const free = 1 - 2 * bars, h = Math.min(free, (0.5 * shape) / (16 / 9)), y = bars + (free - h) * 0.35;
  return [{ x: 0, y, w: 0.5, h }, { x: 0.5, y, w: 0.5, h }];
}
/** Which of the `parts` and the two nearer looks after them is the turn's: in a new shot, seen whole by then, first the nearer ones; then all in turn, the parts twice as often. */
export function whose(turn: number, parts: number): number {
  if (turn < 2) return parts + turn;
  const i = (turn - 2) % (2 * parts + 2), k = i % (parts + 1);
  return k < parts ? k : parts + (i > parts ? 1 : 0);
}

/** The same face, found in both: once, as the larger of the two. */
export function each(faces: Box[]): Box[] {
  const out: Box[] = [];
  for (const f of [...faces].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const x = f.x + f.w / 2, y = f.y + f.h / 2;
    if (!out.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)) out.push(f);
  }
  return out;
}

/** The mean colour of a box of the picture; `c`: red, green, blue, cell by cell. */
export function colourIn(c: ArrayLike<number>, W: number, H: number, x: number, y: number, w: number, h: number): [number, number, number] {
  let r = 0, g = 0, b = 0, n = 0;
  for (let j = Math.max(0, Math.floor(y * H)); j < Math.min(H, Math.ceil((y + h) * H)); j++) for (let i = Math.max(0, Math.floor(x * W)); i < Math.min(W, Math.ceil((x + w) * W)); i++) { const k = (j * W + i) * 3; r += c[k]; g += c[k + 1]; b += c[k + 2]; n++; }
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}
/** How busy a box is: neighbouring cells that differ. */
export function busyIn({ data: l, w: W, h: H }: Grid, x: number, y: number, w: number, h: number): number {
  const x0 = Math.max(0, Math.floor(x * W)), x1 = Math.min(W - 2, Math.ceil((x + w) * W) - 1), y0 = Math.max(0, Math.floor(y * H)), y1 = Math.min(H - 2, Math.ceil((y + h) * H) - 1);
  let s = 0, n = 0;
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const k = j * W + i; s += Math.abs(l[k] - l[k + 1]) + Math.abs(l[k] - l[k + W]); n++; }
  return n ? s / n : 0;
}
