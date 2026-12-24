// A lamp that flashes is not a cut. For two frames, or five, the dark room is white, and then it is as it was; words laid anew
// for the white, and again for the dark, would flicker with it. So a sudden light in a dark shot is waited out before it is believed.

const mean = (a: Float32Array) => { let s = 0; for (const v of a) s += v; return s / a.length; };
const apart = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
/** -1..1: how alike the shapes in two pictures are, however they are lit: their edges, each against the light around it. */
export function shapes(a: Float32Array, b: Float32Array, w: number): number {
  const h = a.length / w, edges = (f: Float32Array) => { const e: number[] = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = f[i - 1], r = f[i + 1], u = f[i - w], d = f[i + w]; e.push((Math.abs(r - l) + Math.abs(d - u)) / ((l + r + u + d) / 4 + 0.047)); } return e; };
  const p = edges(a), q = edges(b), n = p.length, mp = p.reduce((s, v) => s + v, 0) / n, mq = q.reduce((s, v) => s + v, 0) / n;
  let pq = 0, pp = 0, qq = 0; for (let i = 0; i < n; i++) { const x = p[i] - mp, y = q[i] - mq; pq += x * y; pp += x * x; qq += y * y; }
  return pq / Math.max(1e-9, Math.sqrt(pp * qq));
}

/** The longest flash, s: the longest met was five frames of thirty a second. */
export const FLASH = 0.2;
export class Flashes {
  private was: Float32Array | null = null;
  private since = 0;
  private last = -100;
  /** The light is on now, and may go off again. */
  get on() { return !!this.was; }
  /** `cut`: the picture has changed as it does with a cut. What it was: a cut; a flash, going on or just over; or nothing. */
  step(cut: boolean, before: Float32Array | null, next: Float32Array, w: number, now: number): 'cut' | 'flash' | null {
    if (this.was) {
      const was = this.was;
      // Dark again: the same room, or another that was cut to under the light.
      if (apart(was, next) < 0.05) { this.was = null; this.last = now; return shapes(was, next, w) > 0.35 ? 'flash' : 'cut'; }
      // It stays light: a cut after all.
      if (now - this.since > FLASH || (cut && mean(next) < mean(was) + 0.06)) { this.was = null; return 'cut'; }
      return 'flash';
    }
    if (!cut || !before) return null;
    const dark = mean(before);
    if (dark < 0.2 && mean(next) - dark > 0.1 && (now - this.last < 10 || shapes(before, next, w) > 0.2)) { this.was = before; this.since = now; return 'flash'; }
    return 'cut';
  }
}
