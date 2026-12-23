import { beforeAll, describe, expect, it } from 'vitest';
import type { Line, Look, Song } from '../src/stage/types';

// Letters are measured by a canvas; here every letter is as wide as every other.
beforeAll(() => { (globalThis as any).OffscreenCanvas = class { getContext() { return { measureText: (t: string) => ({ width: t.length * 100, actualBoundingBoxLeft: 0, actualBoundingBoxRight: t.length * 100, actualBoundingBoxAscent: 140, actualBoundingBoxDescent: 0 }) }; } }; });
const load = async () => ({ ...(await import('../src/stage/director')), ...(await import('../src/stage/typeset')) });

function song(texts: string[], picture: Song['picture'] = 'film'): Song {
  const count = (t: string) => texts.filter((x) => x === t).length;
  return { id: 'x', title: 't', artist: 'a', picture, lines: texts.map((text, i): Line => ({ start: i * 3, end: i * 3 + 2.6, text, words: null, repeats: count(text) })) };
}
const verse = (n: number) => Array.from({ length: 8 }, (_, i) => `verse ${n} line ${i} goes walking slowly down the road`);
const chorus = ['paper lanterns', 'carry me over the water', 'paper lanterns', 'hold on till the morning'];
const pop = [...verse(1), ...chorus, ...verse(2), ...chorus, ...chorus];

describe('direct', () => {
  it('keeps large type for the lines a song returns to', async () => {
    const { direct } = await load();
    for (const look of ['bold', 'cinema'] as Look[]) {
      const plan = direct(song(pop), look);
      pop.forEach((t, i) => { if (t.startsWith('verse')) expect(plan[i].kind).toBe('verse'); });
      expect(plan.some((p) => p.kind !== 'verse')).toBe(true);
    }
  });
  it('never sets more than its share large, even where every line repeats', async () => {
    const { direct, SHARE } = await load();
    const all = Array.from({ length: 40 }, (_, i) => `the same few words ${i % 8}`);
    for (const [look, most] of [['bold', SHARE.film], ['cinema', SHARE.cinema]] as const) expect(direct(song(all), look).filter((p) => p.kind !== 'verse').length / 40).toBeLessThanOrEqual(most);
  });
  it('sets the same words the same way each time', async () => {
    const { direct } = await load();
    const plan = direct(song(pop), 'bold'), at = pop.map((t, i) => (t === 'carry me over the water' ? plan[i].kind : null)).filter(Boolean);
    expect(new Set(at).size).toBe(1);
  });
  it('sets verses in one size, short or long', async () => {
    const { setLine } = await load();
    const size = (t: string) => setLine(t, { kind: 'verse', behind: false }, 'bold', 1600, 900, () => 0.5).block.pieces[0].size;
    expect(size('walking home')).toBe(size('walking home by the river tonight'));
  });
});
describe('the largest row', () => {
  it('knows a sound from a word', async () => {
    const { light } = await load();
    for (const w of ['AYY', 'ah-oh,', 'Oh', 'yeah', 'na-na', 'ooh', 'woah', 'mmm']) expect(light(w), w).toBe(true);
    for (const w of ['bomb', 'hey-day', 'away', 'ocean', 'name', '사건은', 'day']) expect(light(w), w).toBe(false);
  });
});
describe('lockup', () => {
  it('never makes a sung sound the largest thing said', async () => {
    const { lockup } = await load();
    for (const words of [['거세게', '커져가,', 'ah-oh,', 'ayy'], ['tick', 'tick', 'bomb', 'oh'], ['yeah', 'supernova']]) {
      const b = lockup({ words, voice: 'loud', width: 600, height: 450, maxRows: 4, gap: 16, minSize: 40, maxRowHeight: 250 });
      const loudest = b.pieces.reduce((a, p) => (p.size > a.size ? p : a));
      expect(/^(AH-OH,|AYY|OH|YEAH)$/.test(loudest.text), loudest.text).toBe(false);
    }
  });
});
