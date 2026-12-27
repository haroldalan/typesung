import { describe, expect, it } from 'vitest';
import { amiss, compose, inkOf, loose, onBare, onBody, onFace, remedy, stack, type Rect, type Shot, type Standing, type Type, type Want } from '../src/stage/compose';
import { alike, anotherShot, dropped, each, grid, headsOf, lifting, looksAt, nearer, whose, type Grid } from '../src/stage/grid';

const W = 1600, H = 900;
const word = (n: number, o: Partial<Type> = {}): Type => ({ left: 0, right: n * 0.5, up: 1, down: 0, n, light: false, key: false, rel: 1, space: 0.25, ...o });
/** Somebody standing between two columns, 0..1, from `top` down. */
function shot(people: [number, number, number][], faces: Rect[] = []): Shot {
  const person: Grid = grid(32, 18);
  for (let j = 0; j < 18; j++) for (let i = 0; i < 32; i++) if (people.some(([a, b, top]) => (i + 0.5) / 32 > a && (i + 0.5) / 32 < b && (j + 0.5) / 18 > top)) person.data[j * 32 + i] = 1;
  return { person, faces, usual: grid(32, 18), busy: () => 0.02, toPicture: (x, y, w, h) => [x / W, y / H, w / W, h / H] };
}
const want = (o: Partial<Want> = {}): Want => ({ W, H, frame: { x: 0, y: 0, w: W, h: H }, words: [word(5), word(2, { light: true, rel: 0.5 }), word(6, { key: true, rel: 1.4 })], tall: 250, least: 60, lead: 0.15, hang: false, step: false, mayHide: true, loud: true, known: false, beneath: 0, before: null, whim: 0.3, ...o });
const boxes = (a: Want, s: ReturnType<typeof compose>) => s.puts.map((p, i) => inkOf(a.words[i], p));

const shots: Record<string, Shot> = {
  nobody: shot([]), 'on the right': shot([[0.6, 0.95, 0.15]], [{ x: 0.7, y: 0.2, w: 0.12, h: 0.22 }]), 'on the left': shot([[0.05, 0.4, 0.15]], [{ x: 0.15, y: 0.2, w: 0.12, h: 0.22 }]),
  'in the middle': shot([[0.38, 0.62, 0.1]], [{ x: 0.45, y: 0.15, w: 0.1, h: 0.2 }]), 'a face that fills it': shot([[0.12, 0.88, 0]], [{ x: 0.3, y: 0.1, w: 0.4, h: 0.7 }]), 'a row of people': shot([[0.1, 0.25, 0.4], [0.35, 0.5, 0.35], [0.55, 0.7, 0.4], [0.75, 0.9, 0.4]]),
};
describe('compose', () => {
  for (const [name, s] of Object.entries(shots)) for (const mayHide of [true, false]) for (const loud of [true, false]) it(`${name}, ${mayHide ? 'behind' : 'in front'}, ${loud ? 'loud' : 'spoken'}`, () => {
    const a = want({ mayHide, loud, tall: loud ? 250 : 140 }), set = compose(s, a), all = boxes(a, set);
    expect(set.puts.length).toBe(3);
    for (const b of all) { expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.w).toBeLessThanOrEqual(W + 1); expect(b.y).toBeGreaterThanOrEqual(-1); expect(b.y + b.h).toBeLessThanOrEqual(H + 1); }
    if (!set.behind) expect(onFace(s, all)).toBeLessThan(0.05); else expect(set.lost).toBeLessThanOrEqual(0.2);
    // No two words lie on each other.
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) { const p = all[i], q = all[j]; expect(Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 2 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > 2).toBe(false); }
  });
  for (const [name, s] of Object.entries(shots)) if (name !== 'a face that fills it') for (const great of [true, false]) it(`${name}: asked to, keeps clear of everybody${great ? ', in a great moment too' : ''}`, () => {
    const a = want({ mayHide: false, clear: true, great, tall: great ? 330 : 200 }), set = compose(s, a), all = boxes(a, set);
    expect(set.behind).toBe(false); expect(onBody(s, all)).toBeLessThan(0.06); expect(onFace(s, all)).toBeLessThan(0.02); expect(set.size).toBeGreaterThan(50);
  });
  it('asked to keep clear, may still fill a frame nobody is in', () => { const a = want({ mayHide: false, clear: true, great: true, tall: 330 }), all = boxes(a, compose(shot([]), a)); expect(Math.max(...all.map((b) => b.x + b.w)) - Math.min(...all.map((b) => b.x))).toBeGreaterThan(W * 0.6); });
  it('stands in the picture, not on its black bars', () => {
    const frame = { x: 0, y: 130, w: W, h: 640 }, a = want({ frame });
    for (const s of Object.values(shots)) for (const b of boxes(a, compose(s, a))) { expect(b.y).toBeGreaterThanOrEqual(130); expect(b.y + b.h).toBeLessThanOrEqual(770); }
  });
});
describe('a line on both sides of somebody', () => {
  it('goes on to the right where it ended on the left', () => {
    let seen = 0;
    for (const shot of Object.values(shots)) for (const n of [2, 3, 4, 5, 6]) {
      const a = want({ words: Array.from({ length: n }, (_, i) => word(3 + (i % 3))) }), set = compose(shot, a);
      if (set.how !== 'flank') continue;
      seen++; const k = set.parts[0].to;
      expect(Math.abs(set.puts[k - 1].y - set.puts[k].y)).toBeLessThan(1);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
describe('stack', () => {
  it('fills its box and stays in it', () => { const s = stack([word(4), word(7), word(3)], 800, 500, 400, { lead: 0.15, hang: false, align: 'left', step: false })!; expect(s.w).toBeLessThanOrEqual(801); expect(s.h).toBeLessThanOrEqual(501); expect(Math.max(s.w / 800, s.h / 500)).toBeGreaterThan(0.95); });
});
describe('small words in a narrow place', () => {
  it('stay large enough to read, and in it', () => {
    const words = [word(3, { light: true, rel: 0.46 }), word(10)], o = { lead: 0.15, hang: false, step: false, align: 'left' as const, floor: 34 }, st = stack(words, 200, 400, 250, o)!;
    expect(st.puts[0].k).toBeGreaterThan(33); expect(st.w).toBeLessThanOrEqual(201);
    expect(stack(words, 1400, 800, 250, o)).toEqual(stack(words, 1400, 800, 250, { ...o, floor: 0 }));
  });
});
describe('heads', () => {
  const figure = (g: Grid, x: number, top: number, size: number) => { for (let y = top; y < g.h; y++) { const half = y < top + size * 1.2 ? size / 2 : size * 1.2; for (let i = Math.round(x - half); i < Math.round(x + half); i++) if (i >= 0 && i < g.w) g.data[y * g.w + i] = 1; } };
  it('finds one for each figure, at its top', () => {
    const g = grid(64, 36); figure(g, 12, 12, 4); figure(g, 32, 6, 6); figure(g, 52, 14, 4);
    const h = headsOf(g); expect(h.length).toBe(3);
    expect(h[1].x * 64).toBeCloseTo(29, 0); expect(h[1].y * 36).toBe(6); expect(h[1].w * 64).toBeCloseTo(6, 0);
  });
  it('makes none of an empty frame, nor of a figure cut off above', () => { expect(headsOf(grid(64, 36))).toEqual([]); const g = grid(64, 36); figure(g, 30, 0, 12); expect(headsOf(g)).toEqual([]); });
  it('is kept clear of by words in front, though no face was found', () => {
    const s = shot([[0.44, 0.56, 0.4]]); const heads = [{ x: 0.47, y: 0.4, w: 0.06, h: 0.13 }];
    const a = want({ mayHide: false, tall: 330 }), all = boxes(a, compose({ ...s, heads }, a));
    const hit = all.some((b) => b.x < 0.53 * W && b.x + b.w > 0.47 * W && b.y < 0.53 * H && b.y + b.h > 0.4 * H); expect(hit).toBe(false);
  });
});

describe('an outline that loses somebody', () => {
  const block = (x: number, y: number, w: number, h: number) => { const g = grid(64, 36); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g.data[j * 64 + i] = 1; return g; };
  const face = { x: 0.4, y: 0.2, w: 0.2, h: 0.4 };
  it('is known by somebody gone from one frame to the next', () => { expect(dropped(block(16, 4, 32, 32), block(16, 30, 32, 6), [])).toBe(true); });
  it('or by a face that is still seen', () => { expect(dropped(block(16, 4, 32, 32), block(0, 4, 24, 32), [face])).toBe(true); });
  it('is not one in which they moved, or came', () => { expect(dropped(block(16, 4, 32, 32), block(20, 4, 30, 32), [face])).toBe(false); expect(dropped(block(0, 0, 4, 4), block(16, 4, 32, 32), [face])).toBe(false); });
  it('tells the same shot, brighter or darker, from another', () => {
    const a = Float32Array.from({ length: 200 }, (_, i) => Math.sin(i / 9) * 0.3 + 0.5), b = Float32Array.from({ length: 200 }, (_, i) => Math.sin(i / 5 + 2) * 0.3 + 0.5);
    expect(alike(a, a.map((v) => v * 0.4 + 0.1))).toBeCloseTo(1, 4); expect(alike(a, b)).toBeLessThan(0.5);
  });
});

// Each line was measured on a film: change, change of the frame before, likeness, share that could be followed.
describe('another shot', () => {
  it('is seen in the dark too', () => { for (const [d, w, c, s] of [[0.102, 0.012, 0.22, 0.63], [0.121, 0.036, 0.11, 0.63], [0.086, 0.015, 0.4, 0.28], [0.082, 0.012, 0.13, 0.84], [0.057, 0.012, 0.33, 0.71], [0.118, 0.02, 0.78, 0.44], [0.232, 0.03, -0.13, 0]]) expect(anotherShot(d, w, c, s)).toBe(true); });
  it('is not a flash', () => { for (const [d, w, c, s] of [[0.242, 0.081, 0.97, 0.77], [0.111, 0.096, 0.98, 0.72]]) expect(anotherShot(d, w, c, s)).toBe(false); });
  it('is not a pan', () => { for (const [d, w, c, s] of [[0.043, 0.038, 0.38, 0.47], [0.059, 0.052, 0.27, 0.5], [0.058, 0.056, 0.72, 0.53], [0.121, 0.089, 0.82, 1]]) expect(anotherShot(d, w, c, s)).toBe(false); });
});

describe('lighting a dark picture', () => {
  const even = (l: number, bars = 0) => Float32Array.from({ length: 576 }, (_, i) => (i < bars ? 0 : l));
  it('leaves a bright one, and a black one, as it is', () => { expect(lifting(even(0.6))).toBe(1); expect(lifting(even(0))).toBe(1); });
  it('makes a dark one brighter, within reason, whatever bars it has', () => { expect(lifting(even(0.2))).toBeCloseTo(1.9); expect(lifting(even(0.2, 200))).toBeCloseTo(1.9); expect(lifting(even(0.03))).toBe(2.4); });
});

describe('what the finders of people are shown', () => {
  it('is a film of their own shape, whole', () => { expect(looksAt(16 / 9, 0)).toEqual([{ x: 0, y: 0, w: 1, h: 1 }]); });
  it('is a wider one in two parts, unsqueezed, that reach both ends and leave its bars out', () => {
    for (const [shape, bars] of [[2.39, 0], [16 / 9, 0.128]]) {
      const [a, b] = looksAt(shape, bars);
      expect(a.x).toBe(0); expect(b.x + b.w).toBeCloseTo(1); expect(a.w).toBeGreaterThan(b.x); expect(a.y).toBe(bars);
      expect((a.w * shape) / a.h).toBeCloseTo(16 / 9);
    }
  });
  it('is from nearer by the middle of it, left and right, unsqueezed', () => {
    for (const [shape, bars] of [[16 / 9, 0], [2.39, 0], [16 / 9, 0.128], [4 / 3, 0]]) for (const p of nearer(shape, bars)) { expect((p.w * shape) / p.h).toBeCloseTo(16 / 9); expect(p.y).toBeGreaterThanOrEqual(bars); expect(p.y + p.h).toBeLessThanOrEqual(1 - bars + 1e-9); }
  });
  it('comes round to every part, the nearer ones first in a new shot', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((t) => whose(t, 1))).toEqual([1, 2, 0, 1, 0, 2, 0]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((t) => whose(t, 2))).toEqual([2, 3, 0, 1, 2, 0, 1, 3]);
  });
  it('counts a face seen in both once', () => { expect(each([{ x: 0.4, y: 0.2, w: 0.1, h: 0.2 }, { x: 0.41, y: 0.2, w: 0.11, h: 0.21 }, { x: 0.7, y: 0.2, w: 0.1, h: 0.2 }])).toHaveLength(2); });
});

describe('a line parted round somebody', () => {
  const boxes: Rect[] = [{ x: 200, y: 300, w: 400, h: 120 }, { x: 1000, y: 300, w: 400, h: 120 }];
  it('is two loose ends once they have gone', () => { expect(loose(shot([[0.4, 0.6, 0.1]]), boxes, 1)).toBe(false); expect(loose(shot([]), boxes, 1)).toBe(true); });
  it('is whole when it was never parted', () => { expect(loose(shot([]), boxes, 2)).toBe(false); });
});

describe('a face the outline has missed', () => {
  const f = { x: 0.2, y: 0.3, w: 0.05, h: 0.09 };
  it('is not written over, as one in the outline may be', () => {
    const a = want({ mayHide: true }), s = shot([], [f]), c = compose(s, a);
    expect(onFace(s, c.puts.map((p, i) => inkOf(a.words[i], p)))).toBeLessThan(0.05);
  });
});

describe('half a face in the outline', () => {
  const s = shot([[0.2, 0.4, 0]], [{ x: 0.3, y: 0.3, w: 0.2, h: 0.35 }]);
  it('hides words in its half, and not in the other', () => { expect(onBare(s, [{ x: 0.3 * W, y: 0.4 * H, w: 0.08 * W, h: 0.1 * H }])).toBeLessThan(0.02); expect(onBare(s, [{ x: 0.42 * W, y: 0.4 * H, w: 0.2 * W, h: 0.12 * H }])).toBeGreaterThan(0.05); });
});

describe('a line within a shot', () => {
  const fine: Standing = { behind: true, mayHide: true, lost: 0, worst: 0, face: 0, bare: 0, head: 0, body: 0, stood: 0, near: false };
  it('is left alone when nothing hides it, whatever becomes of the outline', () => { expect(amiss({ ...fine, mayHide: false }, false)).toBe(false); });
  it('waits for somebody who only passes', () => { const s = { ...fine, worst: 0.8, lost: 0.15, near: true }; expect(amiss(s, false)).toBe(true); expect(remedy(s, 0.3, false)).toBe('stay'); });
  it('steps in front of a body, once, before it ends', () => { const s = { ...fine, worst: 0.9, lost: 0.6, body: 0.6 }; expect(remedy(s, 0.4, false)).toBe('front'); expect(remedy(s, 0.4, true)).toBe('stay'); expect(remedy(s, 0.6, true)).toBe('part'); });
  it('never steps in front of a face, and does not stay on one', () => { const s = { ...fine, mayHide: false, worst: 0.9, lost: 0.6, face: 0.2, near: true }; expect(remedy(s, 0.25, false)).toBe('stay'); expect(remedy(s, 0.6, false)).toBe('part'); });
  it('leaves a face the outline has missed, though it stands behind the people', () => { const s = { ...fine, face: 0.3, bare: 0.3 }; expect(amiss(s, false)).toBe(true); expect(remedy(s, 0.6, true)).toBe('part'); expect(amiss({ ...fine, face: 0.3 }, false)).toBe(false); });
});

describe('a great moment', () => {
  it('is there to be read: hardly any of it is ever behind somebody', () => {
    for (const [name, s] of Object.entries(shots)) { const a = want({ great: true, tall: 330 }), c = compose(s, a); if (c.behind) expect(c.lost, name).toBeLessThanOrEqual(0.08); }
  });
  it('covers no face either', () => { for (const [name, s] of Object.entries(shots)) { const a = want({ great: true, tall: 330 }), c = compose(s, a); if (!c.behind) expect(onFace(s, boxes(a, c)), name).toBeLessThan(0.03); } });
});
