import { afterEach, describe, expect, it, vi } from 'vitest';
import { alignIn, placed } from '../src/shared/align';
import { find } from '../src/background/find';
import type { VideoInfo } from '../src/shared/video';

afterEach(() => vi.unstubAllGlobals());
const row = (videoId: string, t: string) => ({ playlistPanelVideoRenderer: { videoId, lengthText: { runs: [{ text: t }] } } });
const wrapped = (a: string, b: string, segment?: any[]) => ({ contents: [{ playlistPanelVideoRenderer: { videoId: 'other' } }, { playlistPanelVideoWrapperRenderer: { primaryRenderer: row(a, '4:17'), counterpart: [{ counterpartRenderer: row(b, '4:37'), segmentMap: segment ? { segment } : {} }] } }] });
const seg = (a: number, b: number, d: number) => ({ primaryVideoStartTimeMilliseconds: String(a), counterpartVideoStartTimeMilliseconds: String(b), durationMilliseconds: String(d) });
const line = (start: number, text = `line at ${start}`) => ({ start, text, words: null });

describe('how a video lines up with its song', () => {
  it('is read from the answer about this video, whichever of the two comes first', () => {
    expect(alignIn(wrapped('V', 'S', [seg(2014, 3000, 254299)]), 'V')).toEqual({ song: 'S', seconds: 277, stretches: [{ video: 2.014, song: 3, length: 254.299 }] });
    expect(alignIn(wrapped('S', 'V', [seg(3000, 2014, 254299)]), 'V')).toEqual({ song: 'S', seconds: 257, stretches: [{ video: 2.014, song: 3, length: 254.299 }] });
  });
  it('is nothing for another video, or when it does not say', () => {
    expect(alignIn(wrapped('V', 'S', [seg(0, 0, 9000)]), 'X')).toBeNull();
    expect(alignIn(wrapped('V', 'S'), 'V')).toBeNull(); expect(alignIn({}, 'V')).toBeNull(); expect(alignIn(null, 'V')).toBeNull();
  });
  it('moves lines, leaves out what was cut, and says twice what plays twice', () => {
    const at = (ls: any[], s: any[]) => placed(ls, s).filter((l) => l.text).map((l) => [+l.start.toFixed(2), l.text]);
    expect(at([line(42.66), line(250.83)], [{ video: 2.014, song: 3, length: 254.299 }])).toEqual([[41.67, 'line at 42.66'], [249.84, 'line at 250.83']]);
    // A film cut: the first verse is not in the map, and a scene stands between the two stretches.
    const film = [{ video: 121.5, song: 86.58, length: 45.96 }, { video: 170.52, song: 132.54, length: 65.46 }];
    expect(at([line(36), line(96), line(140)], film)).toEqual([[130.92, 'line at 96'], [177.98, 'line at 140']]);
    expect(at([line(10)], [{ video: 0, song: 0, length: 30 }, { video: 60, song: 0, length: 30 }])).toEqual([[10, 'line at 10'], [70, 'line at 10']]);
    // Just outside a stretch still belongs to it; well outside does not.
    expect(at([line(29.6), line(35)], [{ video: 5, song: 0, length: 29 }])).toEqual([[34.6, 'line at 29.6']]);
  });
  it('moves the words with their line, and stops them where a scene begins', () => {
    const out = placed([{ start: 5, end: 7, text: 'a b', words: [{ text: 'a', start: 5, end: 6 }, { text: 'b', start: 6, end: 7 }] }], [{ video: 10, song: 0, length: 8 }, { video: 40, song: 8, length: 20 }]);
    expect(out).toEqual([{ start: 15, end: 17, text: 'a b', words: [{ text: 'a', start: 15, end: 16 }, { text: 'b', start: 16, end: 17 }] }, { start: 18, text: '', words: null }]);
  });
});

describe('looking a song up with it', () => {
  const info: VideoInfo = { id: 'al0', title: 'The Test Pattern - Paper Lanterns (Video Song)', author: 'The Test Pattern', seconds: 240, category: 'Music', live: false, artistChannel: true, captions: [] };
  const lrc = Array.from({ length: 12 }, (_, i) => `[00:${10 + i * 4}.00] paper lantern number ${i}`).join('\n');
  const lyrics = { sourceMessage: 'Source: Somebody', timedLyricsData: Array.from({ length: 12 }, (_, i) => ({ lyricLine: `a music lantern ${i}`, cueRange: { startTimeMilliseconds: String(9000 + i * 4000) } })) };
  let n = 0; const asked: string[] = [];
  const sites = (music: boolean, rows: any[] = []) => { asked.length = 0; vi.stubGlobal('fetch', async (u: string, o?: RequestInit) => {
    asked.push(u); const b = o?.body ? JSON.parse(String(o.body)) : {};
    if (u.includes('lrclib')) return new Response(JSON.stringify(rows));
    if (!u.includes('music.youtube')) return new Response('', { status: 404 });
    if (u.includes('/browse')) return new Response(JSON.stringify(lyrics));
    return new Response(JSON.stringify(music && b.videoId === 'SONG' ? { tabs: [{ tabRenderer: { title: 'Lyrics', endpoint: { browseId: 'L' } } }] } : {}));
  }); };
  const v = () => ({ ...info, id: `al${++n}` }), align = { song: 'SONG', seconds: 200, stretches: [{ video: 25, song: 0, length: 200 }] };
  it('asks for it only when told it may, and never for a recording', async () => {
    sites(false); expect(await find(v(), null, { align: 'ask' })).toEqual({ needsAlign: true });
    expect(await find(v(), null)).toHaveProperty('none');
    expect(await find({ ...v(), title: 'Paper Lanterns (Official Audio)' }, null, { align: 'ask' })).not.toHaveProperty('needsAlign');
  });
  it("lays the release's own lyrics on the video", async () => {
    sites(true); const a = await find(v(), null, { align }) as any;
    expect(a.found.fit).toBe('aligned'); expect(a.found.lines[0]).toMatchObject({ start: 34, text: 'a music lantern 0' }); expect(a.found.credit.name).toContain('YouTube Music');
  });
  it('or a copy timed to a recording that long, and no other', async () => {
    const at = (duration: number) => ({ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration, syncedLyrics: lrc });
    sites(false, [at(200), at(170)]); expect((await find(v(), null, { align }) as any).found.lines[0].start).toBe(35);
    sites(false, [at(170)]); expect(await find(v(), null, { align })).toHaveProperty('none');
  });
  it('and goes by the other rules when nobody says', async () => {
    sites(false, [{ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration: 240, syncedLyrics: lrc }]);
    expect((await find(v(), null, { align: null }) as any).found.fit).toBe('length');
  });
});
