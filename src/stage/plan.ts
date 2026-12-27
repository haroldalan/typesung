// Plans a card from the record of the film (record.ts), as an editor would who has seen it: a place that is good for as
// long as the words are up, whoever walks through and whatever the camera does, so that they never have to move; and where
// the film cuts to a shot in which no such place is left, the line is cut there, too.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/plan.test.ts).
import { LEAD, parted, type Card } from './cards';
import { amiss, inkOf, judge, onBare, onBody, onFace, onHead, settings, union, type Put, type Rect, type Setting, type Shot, type Want } from './compose';
import { colourIn, each, grid, over, type Grid } from './grid';
import type { Place as Under } from './ink';
import { strongest } from './colour';
import type { Cam } from './track';

/** One look at the film while a card is up. */
export interface Moment { shot: Shot; hides: boolean; /** What the camera has done to the scene since the card came. */ m: Cam; light: Grid; colours: { data: Float32Array; w: number; h: number } }
/** Where the words of a card in this box are, once the camera has moved so. */
export type Carry = (box: Rect, m: Cam) => (x: number, y: number) => [number, number];
export interface Fit { set: Setting; /** 0..1: how much of the time it stands badly. */ bad: number; /** The same, and how much smaller than wished it is. */ cost: number; under: Under }

/** Work that can be laid down at any `yield` and taken up again: a film goes on meanwhile, and must not wait. */
export type Work<T> = Generator<void, T, void>;
/** Does it all at once. */
export function done<T>(w: Work<T>): T { for (;;) { const r = w.next(); if (r.done) return r.value; } }

/** The place that is best over all these moments, not in one of them. */
export function* fit(ms: Moment[], want: Want, carry: Carry, quick = false): Work<Fit> {
  const a: Want = { ...want, mayHide: want.mayHide && ms.every((m) => m.hides) }, n = ms.length;
  // Everybody who will be there, all at once: what is free among them is free throughout.
  const all = grid(ms[0].shot.person.w, ms[0].shot.person.h), usual = grid(all.w, all.h);
  for (const m of ms) m.shot.person.data.forEach((v, i) => { if (v > all.data[i]) all.data[i] = v; });
  const crowd: Shot = { ...ms[n >> 1].shot, person: all, usual, faces: each(ms.flatMap((m) => m.shot.faces)), heads: each(ms.flatMap((m) => m.shot.heads ?? [])) };
  const pool: Setting[] = [];
  for (const s of [crowd, ms[0].shot, ms[n >> 1].shot].slice(0, n > 1 && !quick ? 3 : 1)) { yield; pool.push(...settings({ ...s, usual }, a).sort((x, y) => y.score - x.score).slice(0, 26)); }
  const known = new Set<string>();
  let best: { set: Setting; worth: number; at: Put[][] } | null = null;
  for (const set of pool) {
    const key = set.puts.map((p) => `${Math.round(p.x / 8)},${Math.round(p.y / 8)},${Math.round(p.k / 4)}`).join(' ');
    if (known.has(key)) continue; known.add(key);
    yield;
    const box = union(set.puts.map((p, i) => inkOf(a.words[i], p))), foot = set.how === 'foot', o = { front: foot, far: set.how === 'flank' };
    const at = ms.map((m) => { const go = carry(box, m.m), [x0, y0] = go(box.x, box.y), [x1, y1] = go(box.x + box.w, box.y), k = box.w ? Math.hypot(x1 - x0, y1 - y0) / box.w : 1; return set.puts.map((p) => { const [x, y] = go(p.x, p.y); return { x, y, k: p.k * k }; }); });
    let j = ms.map((m, i) => judge({ ...m.shot, usual }, a, at[i], o));
    // Behind them all the time, or in front of them all the time.
    const behind = j.every((q) => q.behind); if (!behind && j.some((q) => q.behind)) j = ms.map((m, i) => judge({ ...m.shot, usual }, a, at[i], { ...o, front: true }));
    const scores = j.map((q) => q.score), worth = set.base + (scores.reduce((s, v) => s + v, 0) / n) * 0.55 + Math.min(...scores) * 0.45;
    if (!best || worth > best.worth) best = { set: { ...set, behind, lost: Math.max(...j.map((q) => q.lost)), score: worth }, worth, at };
  }
  const { set, at } = best!, wrong = ms.filter((m, i) => {
    const boxes = at[i].map((p, w) => inkOf(a.words[w], p)), j = judge(m.shot, a, at[i], { front: !set.behind });
    return amiss({ behind: set.behind, mayHide: a.mayHide, lost: j.lost, worst: j.worst, face: onFace(m.shot, boxes), bare: onBare(m.shot, boxes), head: onHead(m.shot, boxes), body: onBody(m.shot, boxes), stood: a.clear ? 0 : a.great ? 0.24 : 0.06, near: false }, true);
  }).length / n;
  return { set, bad: wrong, cost: wrong + (a.loud ? 0.45 : 0.25) * Math.max(0, Math.log2((a.tall * 0.55) / set.size)), under: stands(ms, a, set, at) };
}

/** What the words stand on, taken over all of it: one ink has to do for the whole time. */
function stands(ms: Moment[], a: Want, set: Setting, at: Put[][]): Under {
  let light = 0, least = 1, peak = 0, busy = 0; const colour: [number, number, number] = [0, 0, 0], n = ms.length, sum = new Float32Array(ms[0].colours.data.length);
  ms.forEach((m, i) => {
    const boxes = at[i].map((p, w) => inkOf(a.words[w], p)), b = union(boxes), pic = m.shot.toPicture(b.x, b.y, b.w, b.h), l = over(m.light, ...pic);
    light += l / n; least = Math.min(least, l); busy += m.shot.busy(...pic) / n;
    if (!set.behind) peak = Math.max(peak, ...boxes.map((q) => over(m.light, ...m.shot.toPicture(q.x, q.y, q.w, q.h))));
    colourIn(m.colours.data, m.colours.w, m.colours.h, ...pic).forEach((v, k) => { colour[k] += v / n; });
    m.colours.data.forEach((v, k) => { sum[k] += v / n; });
  });
  // Dark letters want a bright wall all the time: one dark shot, and they are lost.
  return { light: least < 0.5 ? Math.min(light, 0.5) : light, peak, colour, busy, palette: strongest(sum) };
}

/** Lines begin and end with the shots, where they nearly do: a word a blink before a cut waits for it, and one left over for a blink after it goes with it. */
export function onCuts(deck: Card[], between: (a: number, b: number) => number[], known: (a: number, b: number) => boolean): Card[] {
  const out = deck.map((c) => {
    const cut = known(c.in, c.in + 0.3) ? between(c.in + 0.02, c.in + 0.2).pop() : undefined;
    if (cut === undefined) return { ...c };
    const late = (t: number) => Math.max(t, cut + LEAD);
    return { ...c, in: cut, words: c.words.map((w) => ({ ...w, start: late(w.start), end: Math.max(w.end, late(w.start) + 0.1) })), under: c.under.map((u) => ({ ...u, at: late(u.at) })), out: Math.max(c.out, cut + 0.3) };
  });
  out.forEach((c, i) => {
    const next = out[i + 1]?.in ?? Infinity, read = c.words[c.words.length - 1].start + 0.55;
    // A great moment fills the shot it was made for, and ends with it once it is read: over the next it would only be in the way.
    const own = c.great && known(read + 0.35, c.out) ? between(read + 0.35, Math.min(next, c.out))[0] : undefined;
    if (own !== undefined) { c.out = own; c.ends = true; c.rest = false; return; }
    if (!known(c.out - 0.5, c.out + 0.25)) { c.out = Math.min(c.out, next); return; }
    const cut = between(Math.max(read, c.out - 0.5), Math.min(next, c.out + 0.25)).pop();
    if (cut !== undefined) { c.out = cut; c.ends = true; c.rest = false; } else c.out = Math.min(c.out, next);
  });
  return out;
}

export interface Planned { card: Card; fit: Fit }
/** Good enough to be left alone. */
const FINE = 0.15;
/** A card, whole if there is a place for it, else in as few parts as will do, cut where the film cuts. */
export function* plan(card: Card, cuts: number[], fits: (c: Card) => Work<Fit | null>, depth = 0): Work<Planned[] | null> {
  const whole = yield* fits(card);
  if (!whole) return null;
  if (whole.cost <= FINE || depth > 2) return [{ card, fit: whole }];
  const time = (c: Card) => c.out - c.in, cost = (p: Planned[]) => p.reduce((s, x) => s + x.fit.cost * time(x.card), 0) / p.reduce((s, x) => s + time(x.card), 0) + (p.length - 1) * 0.06;
  let best: Planned[] = [{ card, fit: whole }], least = whole.cost;
  for (const t of cuts) {
    if (t < card.in + 0.35 || t > card.out - 0.15) continue;
    // A word sung just before the cut is seen with the next shot. What is over must have been read.
    let k = card.words.findIndex((w) => w.start > t - 0.18); if (k < 0) k = card.words.length;
    if (!k || t - card.words[k - 1].start < 0.3) continue;
    const parts = k < card.words.length ? parted(card, k, t) : [{ ...card, out: t, ends: true, rest: false }];
    if (parts.some((c) => time(c) < 0.3)) continue;
    const all: Planned[] = []; let lost = false;
    for (const p of parts) { const got = yield* plan(p, cuts.filter((x) => x > p.in && x < p.out), fits, depth + 1); if (got) all.push(...got); else lost = true; }
    if (lost) continue;
    const c = cost(all) + (k === card.words.length ? 0.05 : 0) + (parts.some((x) => x.words.every((w) => w.light)) ? 0.4 : 0);
    if (c < least) { least = c; best = all; }
  }
  return best;
}
