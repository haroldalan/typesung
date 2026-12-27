import { follows } from '../src/stage/reading';
import { describe, expect, it } from 'vitest';
import { cards, LEAD, tidy } from '../src/stage/cards';
import type { Line } from '../src/stage/types';

const line = (text: string, start: number, end: number, more: Partial<Line> = {}): Line => ({ text, start, end, words: null, repeats: 1, ...more });
const timed = (text: string, start: number, each: number): Line => line(text, start, start + each * text.split(' ').length, { words: text.split(' ').map((t, i) => ({ text: t, start: start + i * each, end: start + (i + 1) * each })) });
const song = [timed('walking down the river to the old stone bridge at night', 5, 0.3), timed('paper lanterns', 9, 0.5), line('nobody timed the words of this one', 11, 14)];

describe('cards', () => {
  const made = cards('x', song, [false, true, false], 'bold');
  it('says every word once, in order', () => { expect(made.flatMap((c) => c.words.map((w) => w.text)).join(' ')).toBe(song.map((l) => l.text).join(' ')); });
  it('never shows two at a time', () => { made.forEach((c, i) => { expect(c.out).toBeGreaterThan(c.in); if (made[i + 1]) expect(c.out).toBeLessThanOrEqual(made[i + 1].in + 1e-9); }); });
  it('brings each word as it is sung, a touch early', () => { const first = made[0]; expect(first.in).toBeCloseTo(5 - LEAD); expect(first.words[1].start).toBeCloseTo(5.3); });
  it('breaks a long line, and not after a word that leans on the next', () => {
    const mine = made.filter((c) => c.line === 0);
    expect(mine.length).toBeGreaterThan(1);
    for (const c of mine.slice(0, -1)) expect(['the', 'to', 'at']).not.toContain(c.words[c.words.length - 1].text);
  });
  it('keeps what is done to somebody with the doing of it', () => {
    const said = (text: string, loud: boolean) => cards('z', [timed(text, 5, 0.3)], [loud], 'bold').map((c) => c.words.map((w) => w.text).join(' '));
    for (const [text, loud] of [['I want it I got it I want it I got it', true], ['every hand that holds me turns me into stone', false], ['somebody told us they would follow him tomorrow', false]] as const) {
      const all = said(text, loud);
      expect(all.length).toBeGreaterThan(1);
      for (const c of all) expect(c).not.toMatch(/^(it|me|us|him)\b/i);
    }
  });
  it('has one word each card is about, and it says something', () => { for (const c of made) { const k = c.words.filter((w) => w.key); expect(k.length).toBe(1); if (c.words.some((w) => !w.light)) expect(k[0].light).toBe(false); } });
  it('guesses times inside the line where there are none', () => { for (const c of made.filter((c) => c.line === 2)) { expect(c.timed).toBe(false); for (const w of c.words) { expect(w.start).toBeGreaterThanOrEqual(11); expect(w.end).toBeLessThanOrEqual(14); } } });
  it('puts a reading with the word it reads', () => {
    const l = timed('하나 둘 셋', 20, 0.8); l.under = 'hana, dul, set'; l.underWords = l.words; l.repeats = 4;
    const at = cards('y', [l], [true], 'bold').flatMap((c) => c.under.map((u) => [u.text, u.at, c.words.some((w) => Math.abs(w.start - u.at) < 1e-6)]));
    expect(at.map((a) => a[0])).toEqual(['hana', 'dul', 'set']);
    for (const a of at) expect(a[2]).toBe(true);
  });
  it('puts a reading with the word it reads, past those that need none', () => {
    const l = timed('paper 하나 moon 두리둥실', 20, 0.8); l.under = 'hana duridungsil'; l.underWords = l.words!.filter((_, i) => i % 2);
    const at = Object.fromEntries(cards('y', [l], [false], 'bold').flatMap((c) => c.under.map((u) => [u.text, u.at])));
    expect(at.hana).toBeCloseTo(20.8); expect(at.duridungsil).toBeCloseTo(22.4);
  });
  it('leaves no comma hanging after a reading', () => {
    const l = timed('하나 둘 셋', 20, 0.8); l.under = 'hana, dul, set,'; l.underWords = l.words;
    for (const c of cards('y', [l], [false], 'bold')) for (const u of c.under) expect(u.text).not.toMatch(/,$/);
  });
});
describe('a reading of Japanese', () => {
  it('is held in place by the kana', () => {
    expect(follows('空を見ていた', ['sora', 'o', 'mite', 'ita'])).toEqual([0, 1, 2, 4]);
    expect(follows('ずっと東京にいる', ['zutto', 'tōkyō', 'ni', 'iru'])).toEqual([0, 3, 5, 6]);
    expect(follows('キャンディーは甘い', ['kyandī', 'wa', 'amai'])).toEqual([0, 6, 7]);
  });
  it('takes no time over a long line', () => { const t = performance.now(); follows('夜空見上星月光風花雪月の夜に君と僕とが夢見た遠い日々の空の色', 'a b c d e f g h i j k l m n o p q r s t'.split(' ')); expect(performance.now() - t).toBeLessThan(150); });
  it('is left alone where it does not fit, or there are none', () => { expect(follows('空を見た', ['good', 'morning'])).toBeNull(); expect(follows('하나 둘', ['hana', 'dul'])).toBeNull(); });
});
it('sets a typographer’s marks', () => { expect(tidy("don't")).toBe('don’t'); expect(tidy("'cause")).toBe('’cause'); });

describe('a great line', () => {
  it('has its moment in one card: the one that says the name of the song', () => {
    const l = { start: 5, end: 11, text: 'carry me over the river to the paper lanterns', words: null, repeats: 3 };
    const made = cards('g', [l], [true], 'bold', [{ force: 0.9, great: true, worth: 1 }], 'Paper Lanterns');
    expect(made.filter((c) => c.great)).toHaveLength(1);
    expect(made.find((c) => c.great)!.words.map((w) => w.text).join(' ')).toContain('paper lanterns');
    expect(cards('g', [l], [true], 'bold').some((c) => c.great)).toBe(false);
  });
});

describe('a line that is said quickly', () => {
  const quick = (gap: number): Line => { const texts = 'every little number that anybody ever counted over there tonight again'.split(' '); return line(texts.join(' '), 5, 5 + texts.length * gap, { words: texts.map((text, i) => ({ text, start: 5 + i * gap, end: 5 + (i + 1) * gap })) }); };
  const next = (l: Line) => line('after', l.end + 0.02, l.end + 1);
  it('is shown by the phrase, with time to read its last word', () => {
    const fast = quick(0.2), made = cards('q', [fast, next(fast)], [false, false], 'bold').filter((c) => c.line === 0), slow = quick(0.6), calm = cards('q', [slow, next(slow)], [false, false], 'bold').filter((c) => c.line === 0);
    expect(made.length).toBeLessThan(calm.length);
    for (const c of made) { if (c.out - c.in > 0.9) expect(c.out - (c.words[c.words.length - 1].start - LEAD)).toBeGreaterThan(0.45); c.words.forEach((w, i) => { if (i) expect(w.start).toBeGreaterThanOrEqual(c.words[i - 1].start - 1e-9); }); }
  });
  it('never has a word up long before it is sung', () => { const fast = quick(0.2); for (const c of cards('q', [fast, next(fast)], [false, false], 'bold').filter((c) => c.line === 0)) for (const w of c.words) { const own = fast.words!.find((x) => Math.abs(x.end - w.end) < 1e-6)!; expect(own.start - w.start).toBeLessThanOrEqual(0.401); } });
});
