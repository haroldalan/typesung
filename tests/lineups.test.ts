import { describe, expect, it, vi } from 'vitest';
import type { VideoInfo } from '../src/shared/video';
vi.mock('../src/background/lineups.json', () => ({ default: { lineups: { CARRIED: ['SONG', 200, 25, 0, 100, 140, 100, 90], LATE: ['SONG', 200, 25, 0, 200] }, heard: { LATE: [-2.3, 34] } } }));
const { lateBy, lineUp } = await import('../src/background/lineups');
const { find } = await import('../src/background/find');

describe('line-ups carried along', () => {
  it('are read back whole, and only for a video still that long', () => {
    expect(lineUp('CARRIED', 240)).toEqual({ song: 'SONG', seconds: 200, stretches: [{ video: 25, song: 0, length: 100 }, { video: 140, song: 100, length: 90 }] });
    expect(lineUp('CARRIED', 200)).toBeNull(); expect(lineUp('another', 240)).toBeNull(); expect(lineUp('toString', 240)).toBeNull();
  });
  it('say how late a copy is, and only that copy', () => {
    const at = (start: number) => [{ start: 0, text: '' }, { start, text: 'a' }];
    expect(lateBy('LATE', at(34))).toBe(-2.3); expect(lateBy('LATE', at(34.5))).toBe(0); expect(lateBy('CARRIED', at(34))).toBe(0); expect(lateBy('LATE', [])).toBe(0);
  });
  it('lay the lyrics without asking the page, and give way to what YouTube Music says itself', async () => {
    const lyrics = { sourceMessage: 'Source: Somebody', timedLyricsData: Array.from({ length: 12 }, (_, i) => ({ lyricLine: `a music lantern ${i}`, cueRange: { startTimeMilliseconds: String(9000 + i * 4000) } })) };
    vi.stubGlobal('fetch', async (u: string, o?: RequestInit) => {
      const b = o?.body ? JSON.parse(String(o.body)) : {};
      if (!u.includes('music.youtube')) return new Response('', { status: 404 });
      return new Response(JSON.stringify(u.includes('/browse') ? lyrics : b.videoId === 'SONG' ? { tabs: [{ tabRenderer: { title: 'Lyrics', endpoint: { browseId: 'L' } } }] } : {}));
    });
    const info: VideoInfo = { id: 'CARRIED', title: 'Paper Lanterns', author: 'Some Label', seconds: 240, category: 'Entertainment', live: false, artistChannel: false, captions: [] };
    const first = async (how: object) => (await find(info, null, how) as any).found?.lines[0].start;
    expect(await first({ align: 'ask' })).toBe(34); expect(await first({})).toBe(34);
    expect(await first({ align: { song: 'SONG', seconds: 200, stretches: [{ video: 30, song: 0, length: 200 }] }, sure: true })).toBe(39);
    info.id = 'LATE'; expect(await first({ align: 'ask' })).toBeCloseTo(31.7);
  });
});
