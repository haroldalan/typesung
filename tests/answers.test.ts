import { describe, expect, it, vi } from 'vitest';
import { answer, type Kept, type Store } from '../src/background/answers';
import { marksOf, sameWords } from '../src/shared/refused';
import type { Answer, VideoInfo } from '../src/shared/video';

const info = { id: 'v' } as VideoInfo, DAY = 86_400_000;
const found = (text: string, unsure = false): Answer => ({ found: { title: 't', artist: 'a', fit: 'length', credit: null, lines: [{ start: 0, end: 1, text, words: null, repeats: 1 }] }, ...(unsure ? { unsure: true } : {}) });
const store = (k?: Kept): Store & { now: () => Kept | undefined } => { let kept = k; return { get: async () => kept, set: async (_i, v) => { kept = v; }, drop: async () => { kept = undefined; }, now: () => kept }; };
const text = (a: Answer) => ('found' in a ? a.found.lines[0].text : 'none' in a ? `none: ${a.none}` : 'captions');

describe('answers about a song', () => {
  it('are kept, and given again without asking anybody', async () => {
    const s = store(), look = vi.fn(async () => found('one'));
    await answer({ info }, s, look, 0); expect(text(await answer({ info }, s, look, DAY * 29))).toBe('one'); expect(look).toHaveBeenCalledTimes(1);
    await answer({ info }, s, look, DAY * 31); expect(look).toHaveBeenCalledTimes(2);
  });
  it('are not kept when a site did not answer', async () => { const s = store(); await answer({ info }, s, async () => found('one', true), 0); expect(s.now()).toBeUndefined(); await answer({ info }, s, async () => ({ none: 'no lyrics found', unsure: true }), 0); expect(s.now()).toBeUndefined(); });
  it('fall back on older lyrics when nobody can be reached', async () => { const s = store({ at: 0, answer: found('old') }); expect(text(await answer({ info }, s, async () => { throw new Error('down'); }, DAY * 40))).toBe('old'); });
  it('never bring back lyrics just refused, even when nobody can be reached', async () => {
    const s = store({ at: 0, answer: found('wrong') }), a = await answer({ info, again: true, refused: [marksOf([{ text: 'wrong' }])] }, s, async () => ({ none: 'no lyrics found', unsure: true }), 1);
    expect('none' in a).toBe(true); expect(s.now()).toBeUndefined();
  });
  it('never bring back refused lyrics still kept from before the page was left', async () => {
    const wrong = 'words of quite another song', s = store({ at: 0, answer: found(wrong) }), refused = [marksOf([{ text: wrong }])];
    expect(refused[0].length).toBeGreaterThan(0);
    expect(text(await answer({ info, refused }, s, async () => found('right'), 1))).toBe('right');
    const s2 = store({ at: 0, answer: found(wrong) }); expect('none' in await answer({ info, refused }, s2, async () => ({ none: 'no lyrics found', unsure: true }), 1)).toBe(true);
  });
  it('replace what was kept once refused', async () => { const s = store({ at: 0, answer: found('wrong') }); expect(text(await answer({ info, again: true }, s, async () => found('right'), 1))).toBe('right'); expect(text(s.now()!.answer)).toBe('right'); });
  it('say so when a lookup breaks, so that it is tried again', async () => { expect(await answer({ info }, store(), async () => { throw new Error('x'); }, 0)).toMatchObject({ unsure: true }); });
});

describe('refused lyrics', () => {
  const song = ['paper lanterns over the harbour', 'every one of them a letter home', 'I counted seven, then I lost the thread', 'the ferry took the rest of what you said', 'so hold a match against the evening wind', 'and tell me where the other shore begins'].map((text) => ({ text }));
  const known = (lines: string[]) => sameWords(marksOf(song), lines.map((text) => ({ text })));
  it('are known again with other marks, and a line changed', () => { const t = song.map((l) => l.text.toUpperCase().replace(',', '')); t[3] = 'something else altogether here'; expect(known(t)).toBe(true); });
  it('are known again with the lines broken elsewhere', () => { const w = song.map((l) => l.text).join(' ').split(' '); expect(known(Array.from({ length: 12 }, (_, i) => w.slice(i * 4, i * 4 + 4).join(' ')))).toBe(true); });
  it('are not confused with another song that shares a line', () => { expect(known([song[0].text, 'silver morning on the balcony', 'nobody is awake to see it burn', 'the radio is playing something slow', 'and all the windows have begun to turn'])).toBe(false); expect(known([])).toBe(false); });
});
