// What a video shows, kept from one watching for the next: when it cuts, and a few times a second where its people and
// faces are, how light it is and what colour, and how the camera has moved. An editor has seen the whole film before the
// first word is set into it; with this the stage has, too (plan.ts). No picture is kept, only these coarse maps.
// Nothing here draws or reads the page, so it can be tested as it is (tests/plan.test.ts).
import type { Box, Grid } from './grid';
import type { Eyes } from './eyes';
import { back, chain, STILL, type Cam } from './track';

export const PEOPLE = { w: 64, h: 36 }, LIGHT = { w: 32, h: 18 }, COLOUR = { w: 16, h: 9 };
/** Seconds from one look to the next. */
export const EVERY = 0.35;
/** Seconds without one after which nothing is known. */
const BLIND = 0.9;
/** A quarter of an hour of looks: songs are shorter, and what isn't a song is not worth the room. */
const MOST = 2700;

export interface Seen {
  /** Film time, s. */ t: number;
  /** Looks with the same number are one shot, watched through: only between them is the camera's way known. */ leg: number;
  person: Uint8Array; light: Uint8Array; colours: Uint8Array;
  faces: Box[]; heads: Box[]; cam: Cam;
  /** The outline may be trusted to hide words. */ hides: boolean;
  /** Black bars: above and below, and at the sides. */ bars: number; sides: number;
}
/** What is to be remembered of a moment, from what the eyes have made of it. */
export function sight(e: Eyes, at: { t: number; leg: number; cam: Cam; bars: number; sides: number }): Seen {
  return { ...at, cam: { ...at.cam }, person: steps(e.person.data, BITS.person), light: steps(e.light.data, BITS.light), colours: steps(halved(e.colours, LIGHT.w, LIGHT.h), BITS.colours), faces: e.found.map((f) => ({ ...f })), heads: e.guessed.map((f) => ({ ...f })), hides: !e.missed && (e.sure > 0.25 || e.people < 0.01) };
}
const near = (a: number, b: number, by: number) => Math.abs(a - b) < by;
/** Where `t` belongs in a sorted list. */
function place(n: number, at: (i: number) => number, t: number): number { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (at(m) < t) a = m + 1; else b = m; } return a; }

export class Film {
  seen: Seen[] = [];
  cuts: number[] = [];
  /** Something new since it was last kept. */
  fresh = false;
  private legs = 0;
  /** Another shot, or another place in the film. */
  leg() { return ++this.legs; }
  /** Is a look at this moment worth having? The first of each shot always is. */
  wants(t: number): boolean {
    if (this.seen.length >= MOST) return false;
    const i = place(this.seen.length, (k) => this.seen[k].t, t), a = this.seen[i - 1], b = this.seen[i];
    const apart = (s: Seen | undefined) => !s || !near(s.t, t, EVERY * 0.9) || this.between(Math.min(s.t, t), Math.max(s.t, t)).length > 0;
    return apart(a) && apart(b);
  }
  add(s: Seen) {
    // Light and colour hardly change within a shot: once a second will do, and what is the same twice takes no room.
    const i = place(this.seen.length, (k) => this.seen[k].t, s.t), was = this.seen[i - 1]; let first = i - 1; while (first > 0 && this.seen[first - 1].light === was.light) first--;
    if (was && was.leg === s.leg && s.t - this.seen[first].t < 1) { s.light = was.light; s.colours = was.colours; }
    this.seen.splice(i, 0, s); this.fresh = true;
  }
  cut(t: number) { if (this.cuts.some((c) => near(c, t, 0.12))) return; this.cuts.splice(place(this.cuts.length, (k) => this.cuts[k], t), 0, t); this.fresh = true; }
  /** The cuts after `a`, up to `b`. */
  between(a: number, b: number): number[] { const out: number[] = []; for (let i = place(this.cuts.length, (k) => this.cuts[k], a + 1e-4); i < this.cuts.length && this.cuts[i] <= b + 1e-4; i++) out.push(this.cuts[i]); return out; }
  looks(a: number, b: number): Seen[] { const out: Seen[] = []; for (let i = place(this.seen.length, (k) => this.seen[k].t, a); i < this.seen.length && this.seen[i].t <= b; i++) out.push(this.seen[i]); return out; }
  /** Was all of this stretch watched? */
  covers(a: number, b: number): boolean {
    const l = this.looks(a - BLIND, b + BLIND); let at = a;
    for (const s of l) { if (s.t > at + BLIND) return false; at = Math.max(at, s.t); }
    return l.length > 0 && at > b - BLIND;
  }
  /** The first moment from `a` to `b` after which nothing is known for a while; null: all of it was watched. */
  unseen(a: number, b: number): number | null {
    let at = a; for (const s of this.looks(a - EVERY, b)) { if (s.t > at + EVERY * 2) return at; at = Math.max(at, s.t); }
    return at < b - EVERY * 2 ? at : null;
  }
  /** What the camera has done to a scene between two moments; over a cut, words keep the place they have on the screen. */
  moved(a: number, b: number): Cam {
    let m = STILL; const l = this.looks(a - EVERY / 2, b + EVERY / 2);
    for (let i = 1; i < l.length; i++) if (l[i].leg === l[i - 1].leg) m = chain(m, chain(back(l[i - 1].cam), l[i].cam));
    return m;
  }

  /** As bytes: a head of plain words, then the maps, each as its difference from the one before, which is mostly nothing. */
  bytes(): Uint8Array {
    const r = (x: number, k = 1000) => Math.round(x * k) / k, box = (b: Box) => [r(b.x), r(b.y), r(b.w), r(b.h)];
    const head = new TextEncoder().encode(JSON.stringify({ cuts: this.cuts.map((c) => r(c)), seen: this.seen.map((s) => [r(s.t), s.leg, s.faces.map(box), s.heads.map(box), [r(s.cam.x, 1e4), r(s.cam.y, 1e4), r(s.cam.s, 1e4), r(s.cam.r, 1e4)], +s.hides, r(s.bars), r(s.sides)]) }));
    const each = PEOPLE.w * PEOPLE.h + LIGHT.w * LIGHT.h + COLOUR.w * COLOUR.h * 3, out = new Uint8Array(4 + head.length + this.seen.length * each);
    new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4);
    let at = 4 + head.length;
    for (const k of ['person', 'light', 'colours'] as const) this.seen.forEach((s, i) => { const now = s[k], was = this.seen[i - 1]?.[k]; for (let j = 0; j < now.length; j++) out[at++] = now[j] - (was ? was[j] : 0); });
    return out;
  }
  static from(d: Uint8Array): Film {
    const f = new Film(), n = new DataView(d.buffer, d.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(d.subarray(4, 4 + n)));
    const box = ([x, y, w, h]: number[]): Box => ({ x, y, w, h });
    f.cuts = head.cuts;
    f.seen = head.seen.map(([t, leg, faces, heads, [x, y, s, r], hides, bars, sides]: any) => ({ t, leg, faces: faces.map(box), heads: heads.map(box), cam: { x, y, s, r }, hides: !!hides, bars, sides, person: new Uint8Array(PEOPLE.w * PEOPLE.h), light: new Uint8Array(LIGHT.w * LIGHT.h), colours: new Uint8Array(COLOUR.w * COLOUR.h * 3) }));
    let at = 4 + n;
    for (const k of ['person', 'light', 'colours'] as const) f.seen.forEach((s, i) => { const now = s[k], was = f.seen[i - 1]?.[k]; for (let j = 0; j < now.length; j++) now[j] = d[at++] + (was ? was[j] : 0); });
    if (at !== d.length) throw new Error('not a film');
    f.legs = f.seen.reduce((m, s) => Math.max(m, s.leg), 0);
    return f;
  }
}

/** Coarser steps than a byte has: what shimmers in the last bits only makes the record large. */
export function steps(a: ArrayLike<number>, bits: number): Uint8Array { const k = 2 ** bits - 1, out = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, a[i])) * k); return out; }
export const BITS = { person: 2, light: 6, colours: 5 };
export function opened(a: Uint8Array, bits: number): Float32Array { const k = 2 ** bits - 1, out = new Float32Array(a.length); for (let i = 0; i < a.length; i++) out[i] = a[i] / k; return out; }
/** Four cells made one: colours, three numbers to a cell. */
export function halved(c: Float32Array, w: number, h: number): Float32Array {
  const W = w >> 1, H = h >> 1, out = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) { const i = (y * 2 * w + x * 2) * 3 + k; out[(y * W + x) * 3 + k] = (c[i] + c[i + 3] + c[i + w * 3] + c[i + w * 3 + 3]) / 4; }
  return out;
}
export const asGrid = (a: Uint8Array, bits: number, { w, h }: { w: number; h: number }): Grid => ({ data: opened(a, bits), w, h });

const through = async (d: Uint8Array, by: any): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([d as BlobPart]).stream().pipeThrough(by)).arrayBuffer());
/** Small, and as text, which is all the browser's storage takes. */
export async function packed(f: Film): Promise<string> { const d = await through(f.bytes(), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); }
export async function unpacked(s: string): Promise<Film> { return Film.from(await through(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), new DecompressionStream('gzip'))); }
