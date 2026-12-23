import { describe, expect, it } from 'vitest';
import { cast, paced } from '../src/stage/mainline';
import type { Line, Word } from '../src/stage/types';

const word = (text: string, start: number, end: number): Word => ({ text, start, end });
const line = (o: Partial<Line>): Line => ({ start: 10, end: 14, text: '', words: null, repeats: 1, ...o });
// Made-up lines.
const korean = line({ text: '종이 달이 떠', romanized: 'jongi dari tteo', words: [word('종이', 10, 11), word('달이', 11, 12), word('떠', 13, 14)] });

describe('word times on the other writing', () => {
  it('fills it in by the share of the line sung', () => {
    // Four letters over four seconds; eight letters of ours follow at the same pace.
    const t = paced([word('가나', 0, 2), word('다라', 2, 4)], ['gana', 'dara'])!; expect(t).toEqual([{ start: 0, end: 2 }, { start: 2, end: 4 }]);
    const odd = paced([word('가나', 0, 2), word('다라', 2, 4)], ['ga', 'nadara'])!; expect(odd[0]).toEqual({ start: 0, end: 1 }); expect(odd[1]).toEqual({ start: 1, end: 4 });
  });
  it('works where the words do not pair up, as in Japanese', () => {
    const t = paced([word('紙の月が', 5, 7), word('昇る', 7, 8)], ['kami', 'no', 'tsuki', 'ga', 'noboru'])!;
    expect(t).toHaveLength(5); expect(t[0].start).toBe(5); expect(t[4].end).toBeCloseTo(8); t.forEach((x, i) => { expect(x.end).toBeGreaterThan(x.start); if (i) expect(x.start).toBeGreaterThanOrEqual(t[i - 1].start); });
  });
  it('waits through a pause between two words', () => {
    const t = paced([word('가나', 0, 1), word('다라', 3, 4)], ['gana', 'dara'])!; expect(t[0].end).toBe(1); expect(t[1].start).toBe(3);
  });
  it('guesses nothing where no word is timed', () => { expect(paced(null, ['a'])).toBeNull(); expect(paced([], ['a'])).toBeNull(); expect(cast(line({ text: '종이 달', romanized: 'jongi dal' }), 'romanized', true).words).toBeNull(); });
});

describe('the main line', () => {
  it('is the original with its reading beneath', () => { const l = cast(korean, 'original', true); expect(l.text).toBe('종이 달이 떠'); expect(l.under).toBe('jongi dari tteo'); expect(l.words).toBe(korean.words); });
  it('is the reading with the original beneath', () => {
    const l = cast(korean, 'romanized', true); expect(l.text).toBe('jongi dari tteo'); expect(l.under).toBe('종이 달이 떠'); expect(l.said).toBe('종이 달이 떠');
    expect(l.words!.map((w) => w.text)).toEqual(['jongi', 'dari', 'tteo']); expect(l.words![0].start).toBe(10); expect(l.words![2].end).toBeCloseTo(14);
  });
  it('stands alone when the second line is off', () => { expect(cast(korean, 'original', false).under).toBe(''); const l = cast(korean, 'romanized', false); expect(l.under).toBe(''); expect(l.text).toBe('jongi dari tteo'); });
  it('stays as it is when it is in our letters already, or nobody could read it out', () => {
    const english = line({ text: 'paper moon', romanized: 'paper moon' }); for (const m of ['original', 'romanized'] as const) expect(cast(english, m, true)).toMatchObject({ text: 'paper moon', under: '' });
    expect(cast(line({ text: '종이 달' }), 'romanized', true)).toMatchObject({ text: '종이 달', under: '' });
  });
  it('leaves what is said in our letters out of the reading, and its time too', () => {
    const l = cast(line({ text: 'baby 종이 달', romanized: 'baby jongi dal', words: [word('baby', 10, 11), word('종이', 11, 12), word('달', 12, 13)] }), 'original', true);
    expect(l.under).toBe('jongi dal'); expect(l.underWords!.map((w) => w.text)).toEqual(['종이', '달']);
  });
});
