import { afterEach, describe, expect, it, vi } from 'vitest';
import { find } from '../src/background/find';
import { netease, sungIn } from '../src/background/lyrics/netease';
import type { VideoInfo } from '../src/shared/video';

afterEach(() => vi.unstubAllGlobals());
let n = 0;
const info = (more: Partial<VideoInfo> = {}): VideoInfo => ({ id: `n${n++}`, title: 'The Test Pattern - Paper Lanterns (Official Video)', author: 'The Test Pattern', seconds: 200, category: 'Music', live: false, artistChannel: true, captions: [], ...more });
const at = (i: number) => `[00:${String(10 + i * 4).padStart(2, '0')}.00]`;
const lrc = ['[00:00.00] 作词 : Somebody', '[00:01.00] 作曲 : Somebody Else', ...Array.from({ length: 12 }, (_, i) => `${at(i)}paper lantern number ${i}`)].join('\n');
const song = (more = {}) => ({ title: 'Paper Lanterns', artist: 'The Test Pattern / A Guest', durationS: 200, lrc, ...more });
let asked: URL[] = [];
const net = (candidates: unknown[] | number, others: (u: URL) => Response = (u) => (u.host === 'music.youtube.com' ? new Response('{}') : new Response('', { status: 404 }))) => { asked = []; vi.stubGlobal('fetch', async (u: string) => { const url = new URL(u); asked.push(url); return url.pathname !== '/v1/lyrics' ? others(url) : typeof candidates === 'number' ? new Response('{}', { status: candidates }) : new Response(JSON.stringify({ candidates })); }); };
const theirs = () => asked.filter((u) => u.pathname === '/v1/lyrics');

describe('NetEase', () => {
  it('has the song when nobody else does, without its credits', async () => {
    net([song()]); const a: any = await find(info(), null);
    expect(a.found.credit.name).toBe('NetEase Cloud Music'); expect(a.found.lines[0]).toMatchObject({ start: 10, text: 'paper lantern number 0' }); expect(a.found.lines.length).toBe(12); expect(a.unsure).toBeUndefined();
  });
  it('is told the title, the artist and the length, and nothing else', async () => {
    net([]); const i = info(); await find(i, null);
    expect(theirs().length).toBe(1); expect(Object.fromEntries(theirs()[0].searchParams)).toEqual({ title: 'Paper Lanterns', artist: 'The Test Pattern', duration: '200' }); expect(theirs()[0].href).not.toContain(i.id);
  });
  it('is not asked when another has the song', async () => {
    net([song()], (u) => (u.host === 'lrclib.net' ? new Response(JSON.stringify([{ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration: 200, syncedLyrics: lrc }])) : new Response('', { status: 404 })));
    expect(((await find(info(), null)) as any).found.credit.name).toBe('LRCLIB'); expect(theirs()).toEqual([]);
  });
  it('is not asked about what is not a song', async () => { net([song()]); expect(await find(info({ title: 'How to fix a bicycle', author: 'A Workshop', category: 'Howto & Style', artistChannel: false }), null)).toHaveProperty('none'); expect(asked).toEqual([]); });
  it("another song, or somebody else's of that name, is not taken", async () => {
    net([song({ title: 'Silver Morning' }), song({ artist: 'Quite Another Band' })]); expect(await find(info(), null)).toHaveProperty('none');
  });
  it('out of reach is not "no lyrics"', async () => { net(502); expect(await find(info(), null)).toMatchObject({ none: expect.any(String), unsure: true }); });
  it('is asked by the length of the release when the video has another, and that copy is offered', async () => {
    const runs = (t: string) => ({ runs: [{ text: t }] });
    net([song({ durationS: 180 })], (u) => (u.pathname.endsWith('/search') ? new Response(JSON.stringify({ musicResponsiveListItemRenderer: { flexColumns: ['Paper Lanterns', 'The Test Pattern \u2022 Album \u2022 3:00'].map((t) => ({ musicResponsiveListItemFlexColumnRenderer: { text: runs(t) } })), overlay: { videoId: 'song1' } } })) : u.host === 'music.youtube.com' ? new Response('{}') : new Response('', { status: 404 })));
    const a: any = await find(info(), null);
    expect(theirs().map((u) => u.searchParams.get('duration'))).toEqual(['200', '180']); expect(a.none).toBe('no copy fits this video'); expect(a.offer.lines[0].text).toBe('paper lantern number 0');
  });
  it('gives timed lyrics or none', async () => {
    expect(sungIn('[00:00.00] 纯音乐，请欣赏')).toBeNull(); expect(sungIn('a line\nanother\na third\na fourth')).toBeNull();
    net([{ title: 'x' }, null, song({ lrc: 5 }), song()]); expect((await netease('Paper Lanterns', '', 200)).length).toBe(1);
  });
});
