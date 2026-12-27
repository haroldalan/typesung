import { describe, expect, it } from 'vitest';
import { APART, direct, names, nextGreat, refrains, roles, SHARE } from '../src/stage/director';
import { light, written } from '../src/stage/typeset';
import type { Line, Look, Song } from '../src/stage/types';

function song(texts: string[]): Song {
  return { id: 'x', title: 't', artist: 'a', picture: 'film', lines: texts.map((text, i): Line => ({ start: i * 3, end: i * 3 + 2.6, text, words: null, repeats: texts.filter((x) => x === text).length })) };
}
const verse = (n: number) => Array.from({ length: 8 }, (_, i) => `verse ${n} line ${i} goes walking slowly down the road`);
const chorus = ['paper lanterns', 'carry me over the water', 'paper lanterns', 'hold on till the morning'];
const pop = [...verse(1), ...chorus, ...verse(2), ...chorus, ...chorus];

describe('direct', () => {
  it('keeps the loud voice for the lines a song returns to', () => {
    for (const look of ['bold', 'cinema'] as Look[]) {
      const plan = direct(song(pop), look);
      pop.forEach((t, i) => { if (t.startsWith('verse')) expect(plan[i]).toBe(false); });
      expect(plan.some(Boolean)).toBe(true);
    }
  });
  it('never makes more than its share loud, even where every line repeats', () => {
    const all = Array.from({ length: 40 }, (_, i) => `the same few words ${i % 8}`);
    for (const look of ['bold', 'cinema'] as const) expect(direct(song(all), look).filter(Boolean).length / 40).toBeLessThanOrEqual(SHARE[look]);
  });
  it('says the same words the same way each time', () => {
    const plan = direct(song(pop), 'bold');
    for (const line of chorus) expect(new Set(pop.flatMap((t, i) => (t === line ? [plan[i]] : []))).size).toBe(1);
  });
});
describe('the arc of a song', () => {
  const s = song(pop), plan = roles(s, direct(s, 'bold')), begin = (i: number) => s.lines[i].start;
  it('knows where the song comes back to itself', () => {
    expect(refrains(s.lines)).toEqual([[8, 11], [20, 27]]);
    expect(refrains(song(verse(1)).lines)).toEqual([]);
    // Sung twice in a row, a line is an echo and no refrain.
    expect(refrains(song(['one two three', 'four five six', 'one two three', 'four five six']).lines)).toEqual([]);
  });
  it('begins held back, opens with the refrain, and is widest at the end', () => {
    expect(plan[0].force).toBeLessThan(0.2); expect(plan[8].force).toBeGreaterThan(0.6);
    expect(plan[14].force).toBeLessThan(plan[8].force); expect(plan[14].force).toBeGreaterThan(plan[7].force); expect(plan[27].force).toBe(1);
  });
  it('opens slowly where there is no refrain', () => { const l = song(verse(1)), p = roles(l, direct(l, 'bold')).map((r) => r.force); for (let i = 1; i < p.length; i++) expect(p[i]).toBeGreaterThanOrEqual(p[i - 1]); });
  it('has two or three great moments at most, well apart', () => {
    for (const title of ['x', 'Paper Lanterns']) {
      const l = { ...s, title }, at = roles(l, direct(l, 'bold')).flatMap((r, i) => (r.great ? [begin(i)] : []));
      expect(at.length).toBeGreaterThan(0); expect(at.length).toBeLessThanOrEqual(3);
      at.forEach((t, i) => { if (i) expect(t - at[i - 1]).toBeGreaterThanOrEqual(APART); });
    }
  });
  it('makes nothing of a chant, or of a line that says nothing by itself', () => {
    const l = song([...verse(1), 'doh doh doh hey hey hey doh', 'it is what it is', 'paper lanterns', ...verse(2), 'doh doh doh hey hey hey doh', 'it is what it is', 'paper lanterns']), r = roles(l, l.lines.map(() => true));
    for (const i of [8, 9, 19, 20]) expect(r[i].worth).toBe(0);
    expect(r[21].great).toBe(true);
  });
  it('keeps a moment that had no room for a later line, well apart from the others', () => {
    const w = s.lines.map((_, i) => (i === 8 || i === 20 || i === 24 ? 1 - i / 100 : 0));
    expect(nextGreat(s.lines, w, [], -1)).toBe(8); expect(nextGreat(s.lines, w, [], begin(8))).toBe(20);
    expect(nextGreat(s.lines, w, [20], begin(8))).toBeNull(); expect(nextGreat(s.lines, w, [], begin(24))).toBeNull();
  });
  it('knows the song\'s own name in a line', () => {
    const l = (text: string) => ({ ...s.lines[0], text });
    expect(names(l('Paper lanterns, all the way'), 'Paper Lanterns (Live)')).toBe(true);
    expect(names(l('newspaper lanternshop'), 'Paper Lanterns')).toBe(false); expect(names(l('anything'), '')).toBe(false);
  });
});
describe('words', () => {
  it('knows a sound from a word', () => {
    for (const w of ['AYY', 'ah-oh,', 'Oh', 'yeah', 'na-na', 'ooh', 'woah', 'mmm']) expect(light(w), w).toBe(true);
    for (const w of ['bomb', 'hey-day', 'away', 'ocean', 'name', '사건은', 'day']) expect(light(w), w).toBe(false);
  });
  it('writes I as I, in small letters too', () => {
    expect(written('I', 'tight')).toBe('I');
    for (const [a, b] of [['I’M', 'I’m'], ["I'll", "I'll"], ['It', 'it'], ['Hi', 'hi'], ['MIND', 'mind']]) expect([a.toLocaleUpperCase(), b, b.toLowerCase()]).toContain(written(a, 'tight'));
  });
});
