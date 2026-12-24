import { describe, expect, it } from 'vitest';
import { byScraps, fitToCaptions, settle, pickTrack } from '../src/shared/fit';
const words = ['amber', 'river', 'window', 'silver', 'morning', 'garden', 'thunder', 'paper', 'velvet', 'harbor', 'ember', 'lantern'];
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const song = (() => { let t = 10; return Array.from({ length: 30 }, (_, i) => { const l = { start: t, text: `${words[i % 12]} ${words[(i * 5 + 3) % 12]} ${words[(i * 7 + 1) % 12]}` }; t += 2.2 + rnd() * 3; return l; }); })();
describe('fitToCaptions', () => {
  it('finds an intro', () => {
    const got = fitToCaptions(song, song.map((l) => ({ start: l.start + 31.4 + (rnd() - 0.5) * 0.3, end: l.start + 34, text: l.text })))!;
    for (const d of got) expect(Math.abs(d! - 31.4)).toBeLessThan(0.3);
  });
  it('finds a scene in the middle', () => {
    const got = fitToCaptions(song, song.map((l, i) => ({ start: l.start + 5 + (i >= 15 ? 22 : 0), end: l.start + 8, text: l.text })))!;
    expect(got[3]).toBeCloseTo(5, 1); expect(got[26]).toBeCloseTo(27, 1);
  });
  it('fits by rhythm to captions in another language', () => {
    const got = fitToCaptions(song, song.map((l, i) => ({ start: l.start + 18.7, end: l.start + 21, text: `다른 말 ${'가나다라마바사'[i % 7]}${i}` })))!;
    expect(got[0]).toBeCloseTo(18.7, 0);
  });
  it('refuses captions of something else', () => {
    let t = 3; const other = Array.from({ length: 40 }, (_, i) => ({ start: (t += 1 + rnd() * 4), end: t + 1, text: `이야기 ${i}` }));
    expect(fitToCaptions(song, other)).toBeNull();
  });
});
describe('pickTrack', () => {
  const t = (lang: string, auto = false) => ({ id: lang, lang, auto });
  it('takes people\'s captions in the language sung', () => expect(pickTrack([t('en'), t('en', true), t('ko')], '뉴진스')).toMatchObject({ track: { lang: 'en', auto: false }, sung: true }));
  it('never takes a translation for the words', () => expect(pickTrack([t('en'), t('ja')], '에스파')).toMatchObject({ sung: false }) );
});

// Measured on a real music video whose chorus is a chant: pairs that slipped one round are 4.7 s out.
it('a chant paired with its next round moves nothing', () => {
  const real = [0, -4.8, -4.7, 0.1, -1, 0, -0.9, 0.2, 0.3, 0.2, 0.2, -4.5, -4.9, 0.3, 0.2, 0.1, 0.8, 0.2, 0.2, 0.1, 0.3, -4.7, -4.7, 0, -0.7, -0.7, 0.1, 0.3, 0.2, 0.2];
  const got = settle(real)!;
  expect(Math.max(...got.map((d) => Math.abs(d - 0.15)))).toBeLessThan(0.3);
});
it('a scene in the middle moves what follows it', () => {
  const got = settle([...Array(12).fill(8), ...Array(12).fill(31)])!;
  expect(got.slice(0, 11).every((d) => d === 8) && got.slice(13).every((d) => d === 31)).toBe(true);
});

describe('captions a machine misheard', () => {
  // Made-up lines; most syllables of the captions replaced by others, and the lines broken elsewhere.
  const SYL = '가나다라마바사아자차카타파하고노도로모보소오조초코토포호구누두루무부수우주추쿠투푸후기니디리미비시이지치키티피히';
  const make = (seed: number) => { let x = seed; const r = () => (x = (x * 48271) % 2147483647) / 2147483647; const syl = () => SYL[Math.floor(r() * SYL.length)]; return { r, syl, lines: Array.from({ length: 40 }, (_, i) => ({ start: 5 + i * 4.6, text: Array.from({ length: 12 }, (_, k) => (k % 4 === 3 ? ' ' : syl())).join('') })) }; };
  const misheard = (s: ReturnType<typeof make>, shift: number, right: number) => Array.from({ length: 20 }, (_, i) => { const [a, b] = [s.lines[i * 2], s.lines[i * 2 + 1]]; return { start: a.start + shift, end: b.start + shift + 6, text: [...`${a.text} ${b.text}`].map((c) => (c === ' ' || s.r() < right ? c : s.syl())).join('') }; });
  it('still say where the song starts', () => { const s = make(7), caps = misheard(s, 17, 0.6); const d = byScraps(s.lines, caps); expect(d).not.toBeNull(); expect(Math.abs(d! - 17)).toBeLessThan(0.6); expect(fitToCaptions(s.lines, caps)).toHaveLength(40); });
  it('still say so when heard well but broken in the middle of lines', () => {
    const s = make(11), all = s.lines.flatMap((l) => [...l.text].map((c, k) => ({ c, t: l.start + 23 + k * 0.4 })));
    const caps = []; for (let i = 5; i < all.length; i += 17) caps.push({ start: all[i].t, end: all[i].t + 5, text: all.slice(i, i + 17).map((x) => x.c).join('') });
    const fit = fitToCaptions(s.lines, caps); expect(fit).not.toBeNull(); for (const d of fit!) expect(Math.abs(d! - 23)).toBeLessThan(0.8);
  });
  it('say nothing about another song', () => { for (let k = 1; k <= 12; k++) expect(byScraps(make(k * 101).lines, misheard(make(k * 977 + 5), 9, 0.8))).toBeNull(); });
  it('are not used to move a song that already fits by its length', () => { const s = make(7); expect(fitToCaptions(s.lines, misheard(s, 0.6, 0.5), true)).toBeNull(); });
});

describe('a video with a verse cut out', () => {
  // Lines of a song with a chorus that comes round; the video leaves out what is sung from 60 s to 120 s.
  const words = ['silver harbour', 'letters by the window', 'counting every lantern', 'nobody was awake', 'carry me over', 'ferry in the evening', 'radio still playing', 'balcony and morning', 'thread along the shore', 'matches in the wind'];
  const lines = Array.from({ length: 45 }, (_, i) => ({ start: 5 + i * 4, text: i % 9 > 6 ? words[i % 9 - 7] : `${words[(i * 7) % 10]} ${words[(i * 3 + 1) % 10]} ${i}` }));
  const cut = (l: { start: number }) => l.start >= 60 && l.start < 120, later = (l: { start: number }) => l.start >= 120;
  const caps = (every: number) => lines.flatMap((l, i) => (cut(l) || i % every === 1 ? [] : [{ start: l.start - (later(l) ? 60 : 0), end: l.start - (later(l) ? 60 : 0) + 3, text: l.text }]));
  it('loses that verse, and never shows two lines at once', () => {
    for (const every of [3, 4, 99]) {
      const got = fitToCaptions(lines, caps(every))!, times = lines.flatMap((l, i) => (got[i] === null ? [] : [l.start + got[i]!]));
      const wrong = lines.filter((l, i) => !cut(l) && (got[i] === null || Math.abs(got[i]! - (later(l) ? -60 : 0)) > 0.6));
      // Only a line at the very cut that the captions missed may be taken for its neighbour across it.
      expect(wrong.length).toBeLessThanOrEqual(1); for (const l of wrong) expect(lines.indexOf(l) % every).toBe(1);
      expect(lines.filter((l, i) => cut(l) && got[i] !== null).length).toBeLessThanOrEqual(1);
      for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThan(1);
    }
  });
  it('and with nothing cut, every line stays', () => expect(fitToCaptions(lines, lines.map((l) => ({ start: l.start + 7, end: l.start + 10, text: l.text })))).not.toContain(null));
});
