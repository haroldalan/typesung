import { describe, expect, it } from 'vitest';
import { LEAD, parted, type Card } from '../src/stage/cards';
import { inkOf, onBody, onFace, type Rect, type Shot, type Type, type Want } from '../src/stage/compose';
import { done, fit as fitting, onCuts, plan as planning, type Fit, type Moment } from '../src/stage/plan';
import { BITS, COLOUR, Film, LIGHT, packed, PEOPLE, steps, unpacked, type Seen } from '../src/stage/record';
import { grid } from '../src/stage/grid';
import { STILL } from '../src/stage/track';

const fit = (...a: Parameters<typeof fitting>) => done(fitting(...a)), plan = (c: Card, cuts: number[], fits: (c: Card) => Fit) => done(planning(c, cuts, function* (x) { return fits(x); }));
const W = 1600, H = 900, word = (n: number, o: Partial<Type> = {}): Type => ({ left: 0, right: n * 0.5, up: 1, down: 0, n, light: false, key: false, rel: 1, space: 0.25, ...o });
const want: Want = { W, H, frame: { x: 0, y: 0, w: W, h: H }, words: [word(5), word(6, { key: true, rel: 1.4 })], tall: 200, least: 60, lead: 0.15, hang: false, step: false, mayHide: false, loud: true, known: false, beneath: 0, before: null, whim: 0.3 };
/** Somebody from `a` to `b` across the picture, with a face. */
const moment = (a: number, b: number): Moment => {
  const person = grid(64, 36), light = grid(32, 18); light.data.fill(0.2);
  for (let j = 6; j < 36; j++) for (let i = 0; i < 64; i++) if ((i + 0.5) / 64 > a && (i + 0.5) / 64 < b) person.data[j * 64 + i] = 1;
  const mid = (a + b) / 2, shot: Shot = { person, faces: b > a ? [{ x: mid - 0.06, y: 0.2, w: 0.12, h: 0.22 }] : [], heads: [], usual: grid(64, 36), busy: () => 0.02, toPicture: (x, y, w, h) => [x / W, y / H, w / W, h / H] };
  return { shot, hides: false, m: STILL, light, colours: { data: new Float32Array(16 * 9 * 3).fill(0.2), w: 16, h: 9 } };
};
const still = () => (x: number, y: number): [number, number] => [x, y];
const card = (starts: number[], out: number): Card => ({ id: '1.0', line: 1, words: starts.map((s, i) => ({ text: `w${i}`, start: s, end: s + 0.2, light: false, key: !i })), in: starts[0] - LEAD, out, loud: true, repeats: 1, force: 0.6, great: false, under: starts.map((s, i) => ({ text: `u${i}`, at: s })), timed: true, rest: true });

describe('a place for all the time the words are up', () => {
  it('is out of the way of somebody who has yet to walk through it', () => {
    // On the right now; at the left by the end of the line.
    const ms = [[0.7, 0.95], [0.55, 0.8], [0.5, 0.75]].map(([a, b]) => moment(a, b)), f = fit(ms, want, still);
    expect(f.bad).toBe(0);
    const boxes: Rect[] = f.set.puts.map((p, i) => inkOf(want.words[i], p));
    for (const m of ms) expect(onFace(m.shot, boxes)).toBeLessThan(0.03);
    for (const m of ms) expect(onBody(m.shot, boxes)).toBeLessThan(0.05);
  });
  it('is told to be a bad one where there is none', () => { expect(fit([moment(0, 1)], want, still).cost).toBeGreaterThan(0.15); });
  it('has light letters if the wall is dark for only a part of it', () => { const a = moment(0, 0), b = moment(0, 0); a.light.data.fill(0.9); b.light.data.fill(0.1); expect(fit([a, a, a, b], want, still).under.light).toBeLessThanOrEqual(0.5); });
});

describe('a line and the cuts of the film', () => {
  const good = { cost: 0, bad: 0 } as Fit, poor = { cost: 0.8, bad: 0.8 } as Fit;
  it('stays whole where one place will do, whatever is cut', () => { expect(plan(card([1, 1.5, 2.5], 4), [2], () => good)).toHaveLength(1); });
  it('is cut with the film where none will', () => {
    const p = plan(card([1, 1.5, 2.5, 3], 4), [2.2], (c) => (c.in < 2.2 && c.out > 2.2 ? poor : good))!;
    expect(p.map((x) => x.card.words.map((w) => w.text))).toEqual([['w0', 'w1'], ['w2', 'w3']]);
    expect(p[0].card.out).toBe(2.2); expect(p[0].card.ends).toBe(true); expect(p[1].card.in).toBeGreaterThanOrEqual(2.2);
    expect(p[1].card.under.map((u) => u.text)).toEqual(['u2', 'u3']);
  });
  it('is not cut so that a small word is left alone', () => { const c = card([1, 1.5, 2.5], 4); c.words[0].light = c.words[1].light = true; expect(plan(c, [2.2], (x) => (x.in < 2.2 && x.out > 2.2 ? { ...poor, cost: 0.3 } : good))).toHaveLength(1); });
  it('is never cut before what is up could be read', () => { expect(plan(card([1, 2.1, 2.6], 4), [2.35], (c) => (c.in < 2.35 && c.out > 2.35 ? poor : good))).toHaveLength(1); });
  it('loses no word and no reading in two, and none comes before its shot', () => { const [a, b] = parted(card([1, 1.9, 2.5], 4), 1, 2); expect([...a.words, ...b.words].map((w) => w.text)).toEqual(['w0', 'w1', 'w2']); expect(b.words[0].start).toBeCloseTo(2 + LEAD); expect(a.under.length + b.under.length).toBe(3); });
  it('begins with the shot it nearly began with, and ends with the one it nearly ended with', () => {
    const cuts = [1, 3.8], d = onCuts([card([0.95, 1.5], 3.95)], (a, b) => cuts.filter((c) => c > a && c <= b), () => true);
    expect(d[0].in).toBe(1); expect(d[0].words[0].start).toBeCloseTo(1 + LEAD); expect(d[0].out).toBe(3.8);
    expect(onCuts([card([0.95, 1.5], 3.95)], () => cuts, () => false)[0].in).toBeCloseTo(0.95 - LEAD);
  });
  it('ends a great moment with its shot, once it is read', () => {
    const cuts = [1.8, 3, 3.9], cut = (great: boolean) => onCuts([{ ...card([0.95, 1.5], 4.6), great }], (a, b) => cuts.filter((c) => c > a && c <= b), () => true)[0];
    expect(cut(true).out).toBe(3); expect(cut(true).ends).toBe(true); expect(cut(false).out).toBe(4.6);
  });
});

describe('the record of a film', () => {
  const look = (t: number, leg: number, x = 0): Seen => { const p = new Float32Array(PEOPLE.w * PEOPLE.h).map((_, i) => ((i + Math.floor(t * 5)) % 64 < 20 ? 1 : 0)); return { t, leg, person: steps(p, BITS.person), light: steps(new Float32Array(LIGHT.w * LIGHT.h).fill(0.3), BITS.light), colours: steps(new Float32Array(COLOUR.w * COLOUR.h * 3).fill(0.5), BITS.colours), faces: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }], heads: [], cam: { ...STILL, x }, hides: true, bars: 0.1, sides: 0 }; };
  const film = () => { const f = new Film(); for (let i = 0; i < 20; i++) f.add(look(i * 0.2, i < 10 ? 1 : 2, (i % 10) * 0.01)); f.cut(1.99); return f; };
  it('comes back as it was kept', async () => { const f = film(), g = await unpacked(await packed(f)); expect(g.cuts).toEqual(f.cuts); expect(g.seen.length).toBe(20); expect(g.seen[13].person).toEqual(f.seen[13].person); expect(g.seen[7].faces).toEqual(f.seen[7].faces); expect(g.leg()).toBe(3); });
  it('is small enough to keep: light and colour that hardly change are kept once a second', () => { const f = new Film(), a = look(0, 1), b = look(0.4, 1), c = look(0.8, 2); for (const s of [a, b, c]) f.add(s); expect(f.seen[1].light).toBe(a.light); expect(f.seen[2].light).toBe(c.light); expect(f.seen[2].light).not.toBe(a.light); });
  it('knows what it has seen, and what not', () => { const f = film(); expect(f.covers(0.5, 3)).toBe(true); expect(f.covers(3, 6)).toBe(false); f.seen.splice(5, 6); expect(f.covers(0.5, 3)).toBe(false); });
  it('looks a few times a second, and at once in a new shot', () => { const f = film(); expect(f.wants(0.45)).toBe(false); expect(f.wants(4.3)).toBe(true); f.cut(3.83); expect(f.wants(3.86)).toBe(true); });
  it('follows the camera within a shot, and not across a cut', () => { expect(film().moved(0, 1).x).toBeCloseTo(0.05); expect(film().moved(0, 3).x).toBeCloseTo(0.09 + 0.05); });
  it('counts a cut once, however often it is watched', () => { const f = film(); f.cut(2.03); expect(f.cuts).toEqual([1.99]); expect(f.between(1.5, 2.5)).toEqual([1.99]); expect(f.between(2, 3)).toEqual([]); });
});
