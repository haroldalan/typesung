import { describe, expect, it } from 'vitest';
import { choose, elsewhere, grid, HIDDEN, hides, inTheWay, lettersLost, mustMove, onFaces, ON_FACE, over, readable, type Ask, type Grid, type Layout, type Spot, type View } from '../src/stage/placing';

const W = 1600, H = 900;
type Box = [number, number, number, number];
/** A picture with people in it: faces and bodies as boxes, 0..1. */
function view(faces: Box[], bodies: Box[] = faces, usual: Box[] = []): View {
  const fill = (boxes: Box[]): Grid => { const g = grid(64, 36); for (let j = 0; j < 36; j++) for (let i = 0; i < 64; i++) if (boxes.some(([x, y, w, h]) => (i + 0.5) / 64 > x && (i + 0.5) / 64 < x + w && (j + 0.5) / 36 > y && (j + 0.5) / 36 < y + h)) g.data[j * 64 + i] = 1; return g; };
  return { person: fill(bodies), faces: faces.map(([x, y, w, h]) => ({ x, y, w, h })), face: fill(faces), usual: fill(usual), busy: () => 0, toPicture: (x, y, w, h) => [x / W, y / H, w / W, h / H] };
}
/** Two rows of two words, 700 by 260. */
const block: Layout = { w: 700, h: 260, note: null, foot: false, scales: [1, 0.82], words: [[0, 0], [360, 0], [0, 140], [360, 140]].map(([x, y]) => ({ x, y, w: 340, h: 120, letters: 6 })) };
const ask = (more: Partial<Ask> = {}): Ask => ({ W, H, layouts: [block], xs: (w) => [80, W - 80 - w, (W - w) / 2], mids: () => [0.5, 0.35, 0.7], top: 70, foot: 100, mayStandBehind: true, before: null, calm: 1, loyal: 1, hug: 0, edge: W * 0.04, order: 0.03, ...more });
const faceUnder = (v: View, s: Spot) => onFaces(v, block.words, s.x, s.y, s.scale);

describe('over', () => {
  it('counts a cell by how much of it is in the box', () => { const g = grid(2, 1); g.data[1] = 1; expect(over(g, 0, 0, 1, 1)).toBeCloseTo(0.5); expect(over(g, 0.25, 0, 0.5, 1)).toBeCloseTo(0.5); expect(over(g, 0, 0, 0.6, 1)).toBeCloseTo(1 / 6); });
  it('knows nothing outside the picture', () => { expect(over(grid(4, 4), 2, 2, 1, 1)).toBe(0); });
});

describe('a line looking for its place', () => {
  it('stands clear of a face wherever the face is', () => {
    for (const x of [0.05, 0.2, 0.4, 0.6, 0.8]) { const v = view([[x, 0.2, 0.16, 0.35]], [[x - 0.05, 0.2, 0.26, 0.8]]); expect(faceUnder(v, choose(v, ask()))).toBeLessThan(0.02); }
  });
  it('keeps away from where the film usually has its faces', () => {
    const s = choose(view([], [], [[0.02, 0.1, 0.45, 0.8]]), ask()); expect(s.x).toBeGreaterThan(W * 0.45);
  });
  it('comes in where the last line stood', () => {
    const right = choose(view([]), ask({ before: { x: W - 80 - 350, mid: H * 0.5 } })); expect(right.x).toBe(W - 80 - 700);
    const left = choose(view([]), ask({ before: { x: 80 + 350, mid: H * 0.5 } })); expect(left.x).toBe(80);
  });
  it('stays on the stage', () => {
    for (const y of [0, 0.5, 1]) { const s = choose(view([]), ask({ mids: () => [y] })); expect(s.y).toBeGreaterThanOrEqual(70); expect(s.y + 260 * s.scale).toBeLessThanOrEqual(H - 100 + 1); }
  });
  it('stands behind somebody only if all of it can be read', () => {
    let behind = 0;
    for (let x = 0; x < 0.9; x += 0.03) { const v = view([], [[x, 0, 0.12, 1]]); const s = choose(v, ask()); if (s.behind) { behind++; expect(readable(v, block.words, s.x, s.y, s.scale)).toBe(true); } }
    expect(behind).toBeGreaterThan(0);
  });
  it('never stands behind people nobody is sure of', () => { expect(choose(view([]), ask({ mayStandBehind: false })).behind).toBe(false); });
});

describe('beside somebody', () => {
  it('stands right up against them, still readable, where there is room', () => {
    const v = view([[0.62, 0.1, 0.1, 0.2]], [[0.58, 0.1, 0.2, 0.9]]), s = choose(v, ask({ hug: 0.3 }));
    expect(s.x + 700 * s.scale).toBeGreaterThan(0.58 * W - 20); expect(s.x + 700 * s.scale).toBeLessThan(0.6 * W); expect(s.behind).toBe(true);
  });
  it('keeps inside the picture', () => { for (let x = 0; x < 0.9; x += 0.1) { const s = choose(view([], [[x, 0, 0.15, 1]]), ask({ hug: 0.3 })); expect(s.x).toBeGreaterThanOrEqual(W * 0.04 - 1); expect(s.x + 700 * s.scale).toBeLessThanOrEqual(W * 0.96 + 1); } });
  it('stays on the film when there is black beside it', () => { const s = choose(view([], [[0.7, 0, 0.14, 1]]), ask({ hug: 0.3, edge: 220, xs: (w) => [240, W - 240 - w] })); expect(s.x).toBeGreaterThanOrEqual(220); expect(s.x + 700 * s.scale).toBeLessThanOrEqual(W - 220); });
  it('finds a place well within a frame', () => {
    const v = view([[0.4, 0.2, 0.1, 0.2]], [[0.35, 0.2, 0.2, 0.8]]), a = ask({ hug: 0.3, layouts: [block, block, block] }); choose(v, a);
    const t = performance.now(); for (let i = 0; i < 20; i++) choose(v, a); expect((performance.now() - t) / 20).toBeLessThan(8);
  });
});

/** One wide row, as a hook is set, and the same words as a column. */
const wide: Layout = { w: 1240, h: 150, note: null, foot: false, scales: [1], words: [0, 420, 840].map((x) => ({ x, y: 0, w: 400, h: 150, letters: 4 })) };
const tall: Layout = { w: 400, h: 490, note: null, foot: false, scales: [1], words: [0, 170, 340].map((y) => ({ x: 0, y, w: 400, h: 150, letters: 4 })) };
const hidden = (v: View, l: Layout, s: Spot) => (s.behind ? 0 : hides(v, l.words, s.x, s.y, s.scale));

describe('a face under a wide line', () => {
  const small: Box = [0.5, 0.42, 0.06, 0.14], at: Spot = { layout: 0, scale: 1, x: 80, y: 375, behind: false, score: 0 };
  it('is hidden, however little of the line lies on it', () => {
    const v = view([small]);
    expect(onFaces(v, wide.words, at.x, at.y, 1)).toBeLessThan(ON_FACE); expect(hides(v, wide.words, at.x, at.y, 1)).toBeGreaterThan(0.9);
    expect(inTheWay(v, wide.words, at.x, at.y, 1, false)).toBeGreaterThan(ON_FACE); expect(inTheWay(v, wide.words, at.x, at.y, 1, true)).toBeLessThan(ON_FACE);
  });
  it('is not covered to begin with, wherever it is', () => {
    for (let x = 0.05; x < 0.9; x += 0.07) for (const y of [0.15, 0.3, 0.42, 0.55]) { const v = view([[x, y, 0.06, 0.14]]), s = choose(v, ask({ layouts: [wide, tall], mids: () => [0.5, 0.3, 0.72] })); expect(hidden(v, [wide, tall][s.layout], s), `${x} ${y}`).toBeLessThan(HIDDEN); }
  });
  it('sends the line to another height, set as it was, where that will do', () => {
    const v = view([small]), to = elsewhere(v, ask({ layouts: [wide, tall] }), at)!; expect(to.layout).toBe(0); expect(hidden(v, wide, to)).toBeLessThan(HIDDEN);
  });
  it('has the line set as a column where a wide one has nowhere to go', () => {
    const v = view([[0.4, 0.05, 0.3, 0.9]]), to = elsewhere(v, ask({ layouts: [wide, tall] }), at)!; expect(to.layout).toBe(1); expect(hidden(v, tall, to)).toBeLessThan(HIDDEN);
  });
  it('is let be when it is one of a crowd far off', () => { expect(hides(view([[0.5, 0.45, 0.015, 0.035]]), wide.words, at.x, at.y, 1)).toBe(0); });
});

describe('reading from behind', () => {
  const word = (letters: number, w: number) => [{ x: 0, y: 0, w, h: 100, letters }];
  it('a short word loses no letter', () => { const v = view([], [[0, 0, 50 / W, 1]]); expect(lettersLost(v, word(4, 200)[0], 0, 0, 1)).toBe(1); expect(readable(v, word(4, 200), 0, 0, 1)).toBe(false); });
  it('a line half gone is not readable', () => { expect(readable(view([], [[0, 0, 0.25, 1]]), block.words, 0, 0, 1)).toBe(false); });
  it('a line nobody stands on is', () => { expect(readable(view([], [[0.8, 0, 0.2, 1]]), block.words, 0, 0, 1)).toBe(true); });
});

describe('a line that is up', () => {
  /** Plays a line through a film that cuts to somebody else again and again, as the stage does. */
  function play(cuts: Box[], seconds = 4) {
    let v = view([cuts[0]]), s = choose(v, ask()), moved = false; const spots = [s];
    cuts.slice(1).forEach((c, i) => {
      v = view([c]);
      if (mustMove({ onFace: faceUnder(v, s), moved, left: seconds * (1 - (i + 1) / cuts.length), cut: true, since: 0 })) { const to = elsewhere(v, ask(), s); if (to) { s = to; moved = true; spots.push(s); } }
    });
    return spots;
  }
  it('moves once at most, and never changes its setting or size, however the film cuts', () => {
    let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let song = 0; song < 60; song++) {
      const spots = play(Array.from({ length: 10 }, () => [rnd() * 0.8, rnd() * 0.5, 0.1 + rnd() * 0.15, 0.2 + rnd() * 0.3] as Box));
      expect(spots.length).toBeLessThanOrEqual(2);
      for (const s of spots) { expect(s.layout).toBe(spots[0].layout); expect(s.scale).toBe(spots[0].scale); }
    }
  });
  it('is left alone by bodies, hands and whatever else is no face', () => { expect(mustMove({ onFace: 0, moved: false, left: 3, cut: true, since: 9 })).toBe(false); expect(mustMove({ onFace: ON_FACE, moved: false, left: 3, cut: true, since: 9 })).toBe(false); });
  it('does not run when it is nearly over', () => { expect(mustMove({ onFace: 0.8, moved: false, left: 0.5, cut: true, since: 0 })).toBe(false); });
  it('waits, within a shot, to see whether the face stays', () => { expect(mustMove({ onFace: 0.5, moved: false, left: 3, cut: false, since: 0.2 })).toBe(false); expect(mustMove({ onFace: 0.5, moved: false, left: 3, cut: false, since: 0.8 })).toBe(true); });
  it('waits less when the face is mostly hidden', () => { expect(mustMove({ onFace: 0.6, moved: false, left: 1.2, cut: false, since: 0.35 })).toBe(true); expect(mustMove({ onFace: 0.3, moved: false, left: 1.2, cut: false, since: 0.35 })).toBe(false); });
  it('stays where it is if nowhere is better', () => { const v = view([[0, 0, 1, 1]]); expect(elsewhere(v, ask(), choose(v, ask()))).toBeNull(); });
});
