import { describe, expect, it } from 'vitest';
import { direct, SHARE } from '../src/stage/director';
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
