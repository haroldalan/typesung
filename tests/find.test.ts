import { afterEach, describe, expect, it, vi } from 'vitest';
import { find, LONGER, PATIENCE, singer } from '../src/background/find';
import { marksOf } from '../src/shared/refused';
import type { VideoInfo } from '../src/shared/video';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
let n = 0;
const info = (): VideoInfo => ({ id: `v${n++}`, title: 'The Test Pattern - Paper Lanterns (Official Video)', author: 'The Test Pattern', seconds: 200, category: 'Music', live: false, artistChannel: true, captions: [] });
const lrc = Array.from({ length: 12 }, (_, i) => `[00:${String(10 + i * 4).padStart(2, '0')}.00] paper lantern number ${i}`).join('\n');
const has = () => new Response(JSON.stringify([{ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration: 200, syncedLyrics: lrc }]));
const none = () => new Response('', { status: 404 });
/** Sites that answer as told: at once, or never. */
let asked: string[] = [];
const sites = (lrclib: () => Promise<Response>, unison: () => Promise<Response>, music: (u: string, body: any) => Promise<Response> = async () => new Response('{}')) => { asked = []; vi.stubGlobal('fetch', (u: string, o?: RequestInit) => { asked.push(new URL(u).host); return u.includes('lrclib') ? lrclib() : u.includes('music.youtube') ? music(u, JSON.parse(String(o!.body))) : unison(); }); };
/** YouTube Music with one song, whose lyrics are these. */
const runs = (t: string) => ({ runs: [{ text: t }] });
const music = (lines: string[], o: { label?: [string, string]; song?: [string, string]; clock?: string } = {}) => async (u: string, body: any) => new Response(JSON.stringify(
  u.includes('/search') ? { musicResponsiveListItemRenderer: { flexColumns: [o.song?.[0] ?? 'Paper Lanterns', `${o.song?.[1] ?? 'The Test Pattern'} \u2022 Album \u2022 ${o.clock ?? '3:20'}`].map((t) => ({ musicResponsiveListItemFlexColumnRenderer: { text: runs(t) } })), overlay: { videoId: 'song1' } } }
  : u.includes('/browse') ? { sourceMessage: 'Source: Somebody', timedLyricsData: lines.map((t, i) => ({ lyricLine: t, cueRange: { startTimeMilliseconds: String(9000 + i * 4000) } })) }
  : body.context.client.clientName === 'WEB_REMIX' ? { playlistPanelVideoRenderer: { videoId: body.videoId, title: runs(o.label?.[0] ?? ''), longBylineText: runs(`${o.label?.[1] ?? ''} \u2022 5M views`), navigationEndpoint: { musicVideoType: o.label ? 'MUSIC_VIDEO_TYPE_OMV' : 'MUSIC_VIDEO_TYPE_UGC' } } }
  : { tabs: [{ tabRenderer: { title: 'Lyrics', endpoint: { browseId: 'L1' } } }] }));
const theirs = Array.from({ length: 12 }, (_, i) => `a music lantern ${i}`);
const never = () => new Promise<Response>(() => {});

describe('looking a song up', () => {
  it('does not wait on a site that hangs once another has the song', async () => {
    vi.useFakeTimers(); sites(async () => none(), never, music(theirs));
    let answer: any = null; void find(info(), null).then((a) => (answer = a));
    await vi.advanceTimersByTimeAsync(PATIENCE - 50); expect(answer).toBeNull();
    await vi.advanceTimersByTimeAsync(100); expect(answer.found.lines.length).toBe(12); expect(answer.unsure).toBe(true);
  });
  it('goes on to LRCLIB when a site hangs and the other has nothing', async () => {
    vi.useFakeTimers(); sites(async () => has(), never);
    let answer: any = null; void find(info(), null).then((a) => (answer = a));
    await vi.advanceTimersByTimeAsync(LONGER + 50); expect(answer.found.lines.length).toBe(12); expect(answer.unsure).toBe(true);
  });
  it('asks YouTube Music first, and LRCLIB nothing when it has the song', async () => {
    sites(async () => has(), async () => none(), music(theirs));
    const a: any = await find(info(), null); expect(a.found.lines[0].text).toBe('a music lantern 0'); expect(a.found.credit.name).toBe('Somebody via YouTube Music'); expect(a.unsure).toBeUndefined(); expect(asked).not.toContain('lrclib.net');
  });
  it('asks LRCLIB when the others have nothing', async () => {
    sites(async () => has(), async () => none());
    const a: any = await find(info(), null); expect(a.found.credit.name).toBe('LRCLIB'); expect(a.found.lines.length).toBe(12); expect(a.unsure).toBeUndefined();
  });
  it('goes by the name the label gave the video, not by the title above it', async () => {
    sites(async () => none(), async () => none(), music(theirs, { label: ['Lantern Song (Official Music Video)', 'Real Singer & Other'], song: ['Lantern Song', 'Real Singer & Other'] }));
    const a: any = await find({ ...info(), title: 'Lantern Video Song | The Film | An Actor', author: 'A Label' }, null); expect(a.found).toMatchObject({ title: 'Lantern Song', artist: 'Real Singer & Other' });
  });
  it('takes no other song from YouTube Music', async () => {
    sites(async () => none(), async () => none(), music(theirs, { song: ['Another Tune', 'Somebody Else'] }));
    expect(await find(info(), null)).toHaveProperty('none');
  });
  it('takes when words are sung from Unison, and nothing else', async () => {
    const T = (s: number) => `00:${String(Math.floor(s)).padStart(2, '0')}.${String(Math.round((s % 1) * 1000)).padStart(3, '0')}`;
    const ttml = `<tt xmlns="http://www.w3.org/ns/ttml"><body><div>${theirs.map((t, i) => `<p begin="${T(9 + i * 4)}" end="${T(12 + i * 4)}">${t.split(' ').map((w, k) => `<span begin="${T(9 + i * 4 + k * 0.5)}" end="${T(9.4 + i * 4 + k * 0.5)}">${w.toUpperCase()}</span>`).join(' ')}</p>`).join('')}</div></body></tt>`;
    sites(async () => none(), async () => new Response(JSON.stringify({ success: true, data: { song: 'Paper Lanterns', artist: 'The Test Pattern', lyrics: ttml, format: 'ttml', syncType: 'richsync', durationMs: 200000 } })), music(theirs));
    const a: any = await find(info(), null); expect(a.found.credit.name).toContain('YouTube Music'); expect(a.found.lines[0].text).toBe('a music lantern 0');
    expect(a.found.lines[1].words.map((w: any) => w.text.trim())).toEqual(['a', 'music', 'lantern', '1']); expect(a.found.lines[1].words[2].start).toBeCloseTo(14, 1);
  });
  it('looks up what does not look like a song only when the listener says it is one', async () => {
    const v = () => ({ ...info(), title: 'Paper Lanterns - The Test Pattern', category: 'People', artistChannel: false });
    sites(async () => none(), async () => none(), music(theirs)); expect(await find(v(), null)).toEqual({ none: 'not a song' }); expect(asked).toEqual([]);
    expect(await find(v(), null, { sure: true })).toHaveProperty('found');
  });
  it('prefers a copy in the letters it is sung in, wherever it is', async () => {
    const tamil = Array.from({ length: 12 }, (_, i) => `[00:${10 + i * 4}.00] \u0b95\u0bbe\u0b95\u0bbf\u0ba4 \u0bb5\u0bbf\u0bb3\u0b95\u0bcd\u0b95\u0bc1`).join('\n'), v = () => ({ ...info(), captions: [{ id: 'a.ta', lang: 'ta', auto: true }] });
    sites(async () => new Response(JSON.stringify([{ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration: 200, syncedLyrics: tamil }])), async () => none(), music(theirs));
    expect((await find(v(), null) as any).found.credit.name).toBe('LRCLIB');
    sites(async () => none(), async () => none(), music(theirs));
    expect((await find(v(), null) as any).found.credit.name).toContain('YouTube Music');
  });
  it('offers other words, not another copy of the ones refused', async () => {
    const copy = (words: string, duration: number) => ({ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration, syncedLyrics: lrc.replaceAll('paper lantern', words) });
    const all = [copy('paper lantern', 200), copy('Paper Lantern!', 201), copy('silver morning', 200)];
    sites(async () => new Response(JSON.stringify(all)), async () => none());
    const first: any = await find(info(), null); expect(first.found.lines[0].text.toLowerCase()).toContain('paper lantern');
    const refused = [marksOf(first.found.lines)], next: any = await find(info(), null, { refused }); expect(next.found.lines[0].text).toContain('silver morning');
    expect(await find(info(), null, { refused: [...refused, marksOf(next.found.lines)] })).toHaveProperty('none');
  });
});

describe('the singer on the title card', () => {
  it('is only names, where a copy has half a web page', () => {
    expect(singer('A Singer \u00b7 ,  \u00b7 Second \u00b7  &  \u00b7 Third One \u00b7  \u2022  \u00b7 Paper Lanterns (From "Film") \u00b7  \u2022  \u00b7 2026', 'Paper Lanterns')).toBe('A Singer, Second, Third One');
    expect(singer('A Singer, Second, Paper Lanterns (From "Film"), 2026', 'Paper Lanterns')).toBe('A Singer, Second');
  });
  it('is left alone when it is tidy', () => { for (const a of ['A Singer & Second', 'AC/DC', 'Tyler, The Creator', 'Paper Lanterns']) expect(singer(a, 'Paper Lanterns')).toBe(a); });
});
