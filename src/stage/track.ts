// How the camera moves: the shift, size and turn of the picture's background from one frame to the next, so that
// words can stand in the scene and not on the glass. Small grey copies of the frames are enough: points that can be
// followed are followed (Lucas and Kanade, coarse to fine), and the movement most of them share is the camera's.
// Nothing here draws or reads the page, so it can be tested as it is (tests/track.test.ts).

export const TW = 160;
export const TH = 90;

/** What a move does to a point: p' = s·R(p) + t. Points are in picture heights, from the picture's middle, y down. */
export interface Cam { x: number; y: number; /** size */ s: number; /** turn, radians */ r: number }
export const STILL: Cam = { x: 0, y: 0, s: 1, r: 0 };
export const apply = (m: Cam, x: number, y: number): [number, number] => { const c = Math.cos(m.r) * m.s, n = Math.sin(m.r) * m.s; return [c * x - n * y + m.x, n * x + c * y + m.y]; };
/** First a, then b. */
export const chain = (a: Cam, b: Cam): Cam => { const [x, y] = apply(b, a.x, a.y); return { x, y, s: a.s * b.s, r: a.r + b.r }; };
export const back = (m: Cam): Cam => { const s = 1 / m.s, r = -m.r, c = Math.cos(r) * s, n = Math.sin(r) * s; return { x: -(c * m.x - n * m.y), y: -(n * m.x + c * m.y), s, r }; };

interface Frame { x: number; y: number; w: number; h: number }
/** Moves a point of a card (`b`: its box) as the camera has moved the scene since the card was set (`m`), but never quite out of the picture.
 *  `whole`: the picture on the stage; `bare`: the part of it words may stand in, without black bars. */
export function carried(b: Frame, m: Cam, whole: Frame, bare: Frame, W: number, H: number): (x: number, y: number) => [number, number] {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, P = whole.h, X = whole.x + whole.w / 2, Y = whole.y + whole.h / 2;
  const [u, v] = apply(m, (cx - X) / P, (cy - Y) / P), dx = u * P + X - cx, dy = v * P + Y - cy;
  // No nearer to the camera than it still fits, and never out over the edge of the picture; it grows a little while it stands, too.
  const z = Math.min(Math.exp(0.42 * Math.tanh(Math.log(m.s) / 0.42)), Math.max(1, (bare.w * 0.94) / b.w)), r = 0.16 * Math.tanh(m.r / 0.16), c = Math.cos(r) * z, n = Math.sin(r) * z;
  const w = (b.w / 2) * z * 1.04 + W * 0.01, h = (b.h / 2) * z * 1.04;
  // Easy at first, then ever stiffer towards the edge; what grows beside the edge is pushed in by it.
  const held = (d: number, less: number, more: number) => { const room = Math.max(H * 0.012, d > 0 ? more : less); return less + more < 0 ? (more - less) / 2 : Math.max(-less, Math.min(more, room * Math.tanh(d / room))); };
  const hx = held(dx, cx - w - bare.x, bare.x + bare.w - cx - w), hy = held(dy, cy - h - bare.y, bare.y + bare.h - cy - h);
  return (x, y) => [cx + hx + c * (x - cx) - n * (y - cy), cy + hy + n * (x - cx) + c * (y - cy)];
}

interface Level { d: Float32Array; w: number; h: number }
function pyramid(d: Float32Array): Level[] {
  const out: Level[] = [{ d, w: TW, h: TH }];
  for (let k = 0; k < 2; k++) {
    const { d: a, w, h } = out[k], W = w >> 1, H = h >> 1, b = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * w + x * 2; b[y * W + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4; }
    out.push({ d: b, w: W, h: H });
  }
  return out;
}
const at = (l: Level, x: number, y: number): number => {
  x = Math.max(0, Math.min(l.w - 1.001, x)); y = Math.max(0, Math.min(l.h - 1.001, y));
  const i = x | 0, j = y | 0, f = x - i, g = y - j, k = j * l.w + i, d = l.d;
  return (d[k] * (1 - f) + d[k + 1] * f) * (1 - g) + (d[k + l.w] * (1 - f) + d[k + l.w + 1] * f) * g;
};
/** A square of `l` about a point, `r` each way, into `out`. All its samples fall alike between the pixels, so the shares are worked out once. */
function patch(l: Level, x: number, y: number, r: number, out: Float32Array) {
  const i = Math.floor(x), j = Math.floor(y), side = 2 * r + 1;
  let n = 0;
  if (i - r < 0 || j - r < 0 || i + r + 1 >= l.w || j + r + 1 >= l.h) { for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) out[n++] = at(l, x + p, y + q); return; }
  const f = x - i, g = y - j, a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, e = f * g, d = l.d, w = l.w;
  for (let q = 0; q < side; q++) for (let p = 0, k = (j - r + q) * w + i - r; p < side; p++, k++) out[n++] = d[k] * a + d[k + 1] * b + d[k + w] * c + d[k + w + 1] * e;
}
const R = 4, N = (2 * R + 1) ** 2, W2 = 2 * R + 3;
const T = new Float32Array(N), GX = new Float32Array(N), GY = new Float32Array(N), AROUND = new Float32Array(W2 * W2), THERE = new Float32Array(N);

/** Where a point of `a` went in `b`, px of the finest level; null where it can't be told. */
function follow(a: Level[], b: Level[], px: number, py: number, gx: number, gy: number): [number, number] | null {
  let u = gx / 4, v = gy / 4;
  for (let k = 2; k >= 0; k--) {
    const A = a[k], B = b[k], x = (px + 0.5) / (1 << k) - 0.5, y = (py + 0.5) / (1 << k) - 0.5;
    let xx = 0, xy = 0, yy = 0, n = 0;
    patch(A, x, y, R + 1, AROUND);
    for (let j = 1; j < W2 - 1; j++) for (let i = 1; i < W2 - 1; i++, n++) {
      const q = j * W2 + i, dx = (AROUND[q + 1] - AROUND[q - 1]) / 2, dy = (AROUND[q + W2] - AROUND[q - W2]) / 2;
      T[n] = AROUND[q]; GX[n] = dx; GY[n] = dy; xx += dx * dx; xy += dx * dy; yy += dy * dy;
    }
    const det = xx * yy - xy * xy, low = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2;
    if (low > 0.0012 && det > 1e-9) for (let go = 0; go < 6; go++) {
      let ex = 0, ey = 0;
      patch(B, x + u, y + v, R, THERE);
      for (n = 0; n < N; n++) { const e = T[n] - THERE[n]; ex += e * GX[n]; ey += e * GY[n]; }
      const du = (yy * ex - xy * ey) / det, dv = (xx * ey - xy * ex) / det;
      u += du; v += dv;
      if (du * du + dv * dv < 0.0004) break;
    } else if (k === 0) return null;
    if (Math.abs(u) > A.w / 3 || Math.abs(v) > A.h / 3) return null;
    if (k) { u *= 2; v *= 2; continue; }
    // Is it the same thing there? Changes of light and things passing in front are not movement.
    let off = 0;
    patch(B, x + u, y + v, R, THERE);
    for (n = 0; n < N; n++) off += Math.abs(T[n] - THERE[n]);
    if (off / N > 0.045) return null;
  }
  return [u, v];
}

export class Tracker {
  private last: Level[] | null = null;
  private guess: Cam = STILL;
  /** How many points agreed, of those followed: 0..1. */
  sure = 0;
  forget() { this.last = null; this.guess = STILL; this.sure = 0; }

  /** The camera's move since the frame before. `grey`: TW by TH, 0..1. `person`: how much somebody is in the way at a point of the picture, 0..1. */
  step(grey: Float32Array, person?: (x: number, y: number) => number): Cam {
    const now = pyramid(grey), was = this.last;
    this.last = now;
    if (!was) return STILL;
    const g = was[0], pts: [number, number, number, number][] = [];
    const CX = 12, CY = 7;
    for (let cy = 0; cy < CY; cy++) for (let cx = 0; cx < CX; cx++) {
      // The strongest corner of each cell.
      let best = 0, bx = 0, by = 0;
      const x0 = 6 + (cx * (TW - 12)) / CX, y0 = 6 + (cy * (TH - 12)) / CY, x1 = x0 + (TW - 12) / CX, y1 = y0 + (TH - 12) / CY;
      for (let y = y0 | 0; y < y1; y += 2) for (let x = x0 | 0; x < x1; x += 2) {
        const i = y * TW + x, d = g.d, dx = d[i + 1] - d[i - 1], dy = d[i + TW] - d[i - TW], ex = d[i + TW + 1] - d[i - TW - 1], ey = d[i + TW - 1] - d[i - TW + 1];
        const s = Math.min(Math.abs(dx) + Math.abs(ex), Math.abs(dy) + Math.abs(ey));
        if (s > best) { best = s; bx = x; by = y; }
      }
      if (best < 0.02 || (person && person((bx + 0.5) / TW, (by + 0.5) / TH) > 0.4)) continue;
      const hx = (bx + 0.5 - TW / 2) / TH, hy = (by + 0.5 - TH / 2) / TH, [qx, qy] = apply(this.guess, hx, hy);
      const to = follow(was, now, bx, by, (qx - hx) * TH, (qy - hy) * TH);
      if (to) pts.push([hx, hy, hx + to[0] / TH, hy + to[1] / TH]);
    }
    const m = agree(pts);
    this.sure = m ? m.share : 0;
    // Too few to say: it goes on as it went, and soon stops.
    if (!m || m.share < 0.4 || m.n < 8) { const h = this.guess; this.guess = { x: h.x * 0.6, y: h.y * 0.6, s: 1 + (h.s - 1) * 0.6, r: h.r * 0.6 }; return this.guess; }
    // Less than the tracker itself is good for is no movement at all.
    if (Math.abs(m.cam.x) + Math.abs(m.cam.y) < 0.0002 && Math.abs(m.cam.s - 1) < 0.0004 && Math.abs(m.cam.r) < 0.0003) return (this.guess = STILL);
    return (this.guess = m.cam);
  }
}

/** The camera's way as words follow it. A hand trembles and the tracker errs by a pixel or two: letters that copy that seem to shake.
 *  They stand quite still until the camera has really gone somewhere, and then glide after it. */
export class Steady {
  private goal = [0, 0, 1, 0]; private at = [0, 0, 1, 0]; private speed = [0, 0, 0, 0];
  forget() { this.goal = [0, 0, 1, 0]; this.at = [0, 0, 1, 0]; this.speed = [0, 0, 0, 0]; }
  /** `cam`: where the camera has gone since the cut; `dt`: seconds of film since the last frame. */
  step(cam: Cam, dt: number): Cam {
    const to = [cam.x, cam.y, cam.s, cam.r], t = Math.min(0.1, Math.max(0, dt)), w = 2 / GLIDE, k = Math.exp(-w * t);
    for (let i = 0; i < 4; i++) {
      this.goal[i] = Math.max(to[i] - LOOSE[i], Math.min(to[i] + LOOSE[i], this.goal[i]));
      const off = this.at[i] - this.goal[i], v = (this.speed[i] + w * off) * t;
      this.speed[i] = (this.speed[i] - w * v) * k; this.at[i] = this.goal[i] + (off + v) * k;
    }
    const [x, y, s, r] = this.at; return { x, y, s, r };
  }
}
/** What the camera may do without the words minding: shift in picture heights, size, turn. */
const LOOSE = [0.014, 0.014, 0.018, 0.014];
/** Seconds the words take to come after it. */
const GLIDE = 0.35;

/** The one move most of the points made. */
function agree(p: [number, number, number, number][]): { cam: Cam; share: number; n: number } | null {
  if (p.length < 6) return null;
  const close = (m: Cam, tol: number) => p.filter(([x, y, u, v]) => { const [a, b] = apply(m, x, y); return Math.abs(a - u) + Math.abs(b - v) < tol; });
  let best: typeof p = [], h = 12345;
  const pick = () => { h = (Math.imul(h, 1103515245) + 12345) >>> 0; return p[(h >>> 8) % p.length]; };
  for (let go = 0; go < 70; go++) {
    const a = pick(), b = pick(), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (l < 0.04) continue;
    const ex = b[2] - a[2], ey = b[3] - a[3], c = (dx * ex + dy * ey) / l, n = (dx * ey - dy * ex) / l, s = Math.hypot(c, n);
    if (s < 0.8 || s > 1.25) continue;
    const m: Cam = { s, r: Math.atan2(n, c), x: a[2] - (c * a[0] - n * a[1]), y: a[3] - (n * a[0] + c * a[1]) }, got = close(m, 0.007);
    if (got.length > best.length) best = got;
  }
  if (best.length < 5) return null;
  let cam = STILL;
  for (let go = 0; go < 2; go++) {
    // Least squares over those that agree.
    const n = best.length, mean = [0, 1, 2, 3].map((k) => best.reduce((a, q) => a + q[k], 0) / n);
    let c = 0, s = 0, l = 0;
    for (const q of best) { const x = q[0] - mean[0], y = q[1] - mean[1], u = q[2] - mean[2], v = q[3] - mean[3]; c += x * u + y * v; s += x * v - y * u; l += x * x + y * y; }
    c /= l; s /= l;
    cam = { s: Math.hypot(c, s), r: Math.atan2(s, c), x: mean[2] - (c * mean[0] - s * mean[1]), y: mean[3] - (s * mean[0] + c * mean[1]) };
    const next = close(cam, 0.005); if (next.length < 5) break; best = next;
  }
  return { cam, share: best.length / p.length, n: best.length };
}
