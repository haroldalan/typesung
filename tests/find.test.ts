import { afterEach, describe, expect, it, vi } from 'vitest';
import { translated, find, LONGER, PATIENCE, singer } from '../src/background/find';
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
const sites = (lrclib: () => Promise<Response>, unison: () => Promise<Response>, music: (u: string, body: any) => Promise<Response> = async () => new Response('{}')) => { asked = []; vi.stubGlobal('fetch', (u: string, o?: RequestInit) => { asked.push(new URL(u).host); return u.includes('/v1/lyrics') ? Promise.resolve(new Response('{"candidates":[]}')) : u.includes('lrclib') ? lrclib() : u.includes('music.youtube') ? music(u, JSON.parse(String(o!.body))) : unison(); }); };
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
  it('takes a recording a few seconds longer or shorter for a lyric video, which begins with it, and for nothing else', async () => {
    const at = async (title: string, seconds: number, more: Partial<VideoInfo> = {}, caps: any = null) => { sites(async () => none(), async () => none(), music(theirs)); return await find({ ...info(), title, seconds, ...more }, caps) as any; };
    for (const s of [196, 204, 206]) { const a = await at('The Test Pattern - Paper Lanterns (Lyric Video)', s); expect(a.found?.lines[0].start, String(s)).toBe(9); expect(a.found.fit).toBe('length'); }
    expect(await at('The Test Pattern - Paper Lanterns (Lyric Video)', 212)).toHaveProperty('none');
    // A film's cut may begin with a scene: four seconds off is worse than nothing.
    expect(await at('The Test Pattern - Paper Lanterns (Video Song)', 204)).toHaveProperty('none');
    expect(await at('The Test Pattern - Paper Lanterns (Live) Lyrics', 204)).toHaveProperty('none');
    // Another song of that length, whatever the video is.
    expect(await at('The Test Pattern - Silver Morning (Lyric Video)', 204)).toHaveProperty('none');
  });
  it('does not believe a length when the same times are filed under another', async () => {
    const at = (seconds: number) => ({ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration: seconds, syncedLyrics: lrc });
    const given = async (lengths: number[], more: any[] = [], seconds = 240) => { sites(async () => new Response(JSON.stringify([...lengths.map(at), ...more])), async () => none()); return await find({ ...info(), title: 'The Test Pattern - Paper Lanterns (Video Song)', seconds }, null) as any; };
    // A film cut with a scene before the song, and the album's lyrics saved under its length.
    expect(await given([241, 198, 198, 197])).toHaveProperty('none');
    expect((await given([198, 198, 241], [], 198)).found.fit).toBe('length');
    // Shorter than the album, its ending cut: the times hold, unless they run past the end.
    expect((await given([180, 198, 198], [], 180)).found.lines[0].start).toBe(10);
    expect(await given([50, 198, 198], [], 50)).toHaveProperty('none');
    // A few seconds more at the end, or nobody to say otherwise.
    expect(await given([241, 237, 237, 236])).toHaveProperty('found');
    expect(await given([241])).toHaveProperty('found');
    expect(await given([241, 198])).toHaveProperty('found');
    // Timed to the film cut itself: other times than the album's.
    const cut = { ...at(240), syncedLyrics: lrc.replace(/\[00:/g, '[01:') };
    expect((await given([241, 198, 198], [cut])).found.lines[0].start).toBe(70);
  });
  it('takes a copy spelled out in our letters when none in its own fits, and its own words where YouTube Music has them at the same times', async () => {
    const tamil = Array.from({ length: 12 }, (_, i) => `காகித விளக்கு ${'அஆஇஈஉஊஎஏஐஒஓக'[i]}`), at = (from: number) => tamil.map((t, i) => `[00:${String(from + i * 4).padStart(2, '0')}.00] ${t}`).join('\n');
    const row = (duration: number, syncedLyrics: string) => ({ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration, syncedLyrics });
    const look = async (rows: any[], m?: any) => { sites(async () => new Response(JSON.stringify(rows)), async () => none(), m); return (await find({ ...info(), title: 'The Test Pattern - Paper Lanterns (Video Song)', seconds: 180 }, null) as any).found; };
    expect((await look([row(180, lrc), row(200, at(10))])).lines[0].text).toBe('paper lantern number 0');
    expect((await look([row(180, lrc), row(180, at(10))])).lines[0].text).toBe(tamil[0]);
    // YouTube Music's begin at 9 s, four seconds a line; its recording is 200 s long.
    const same = await look([row(180, lrc.replace(/\.00\]/g, '.00]').replace(/\[00:(\d\d)/g, (_, s) => `[00:${String(+s - 1).padStart(2, '0')}`))], music(tamil));
    expect(same.lines[0].text).toBe(tamil[0]); expect(same.credit.name).toContain('YouTube Music');
    expect((await look([row(180, lrc.replace(/\[00:/g, '[01:'))], music(tamil))).lines[0].text).toBe('paper lantern number 0');
  });
  it('and not where the captions are other words', async () => {
    const own = Array.from({ length: 12 }, (_, i) => ({ start: 5 + i * 5.3, end: 8 + i * 5.3, text: `quite another thing said here ${'abcdefghijkl'[i]}` })), track = { id: 'en', lang: 'en', auto: true };
    sites(async () => none(), async () => none(), music(theirs));
    const v = { ...info(), title: 'The Test Pattern - Paper Lanterns (Lyric Video)', seconds: 204, captions: [track] };
    expect(await find(v, null)).toEqual({ needsCaptions: true });
    expect(await find(v, { own, auto: true, sung: true, lang: 'en' })).toHaveProperty('none');
    // Nothing but "[Music]" says nothing against it.
    expect(await find(v, { own: own.map((c) => ({ ...c, text: '[Music]' })), auto: true, sung: true, lang: 'en' })).toHaveProperty('found');
  });
  it("does not take a translation for the song's own words, whatever the captions are labelled", async () => {
    const english = ['Over the river I will wait for you', 'My lantern and your silver morning', 'What will the water say to you', 'This is the road that we are walking', 'Won\u2019t you carry me with your song', 'You are the paper moon of my heart'];
    const tamil = ['\u0ba8\u0bbf\u0bb2\u0bbe \u0bb5\u0bbe', '\u0b95\u0bbe\u0b95\u0bbf\u0ba4 \u0bb5\u0bbf\u0bb3\u0b95\u0bcd\u0b95\u0bc1', '\u0b86\u0bb1\u0bc1 \u0baa\u0bbe\u0b9f\u0bc1\u0ba4\u0bc1'], spelled = ['nila vaa en nenjil', 'kaagitha vilakku eriyuthe', 'aaru paaduthu kelu kanne', 'un kural ketkum neram', 'main to is raat ka the', 'tere liye me hi hoon'];
    const at = async (texts: string[], lang: string) => {
      sites(async () => none(), async () => none());
      const own = Array.from({ length: 18 }, (_, i) => ({ start: 5 + i * 5, end: 8 + i * 5, text: texts[i % texts.length] }));
      return await find({ ...info(), captions: [{ id: `.${lang}`, lang, auto: false }] }, { own, auto: false, sung: true, lang }) as any;
    };
    expect(await at(english, 'ta')).toHaveProperty('none');
    expect((await at(english, 'en')).found?.fit).toBe('captions-text');
    expect((await at(tamil, 'ta')).found?.fit).toBe('captions-text');
    expect((await at([...tamil, ...english.slice(0, 2)], 'ta')).found?.fit).toBe('captions-text');
    expect((await at(spelled, 'ta')).found?.fit).toBe('captions-text');
  });
  it('knows a translation labelled English by how the song is sung', () => {
    const english = Array.from({ length: 8 }, () => 'You are the moon of my heart and I will wait for you'), copy = (text: string) => ({ lines: [{ text }] });
    expect(translated(english, 'en', [copy('\u0ba8\u0bbf\u0bb2\u0bbe \u0bb5\u0bbe')])).toBe(true); expect(translated(english, 'en', [copy('You are the moon')])).toBe(false); expect(translated(english, 'en', [])).toBe(false);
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
  it('is not sure of "none" when the player would not give the captions a copy needed', async () => {
    // YouTube Music's copy runs 20 s longer than the video: only the video's captions can say where it lies.
    const v = () => ({ ...info(), captions: [{ id: '.en', lang: 'en', auto: false }] }), caps = { own: [], auto: false, sung: true, lang: 'en' };
    sites(async () => none(), async () => none(), music(theirs, { clock: '3:40' }));
    expect(await find(v(), null)).toEqual({ needsCaptions: true });
    expect(await find(v(), { ...caps, unread: true })).toMatchObject({ none: 'no copy fits this video', unsure: true });
    expect(await find(v(), caps)).not.toHaveProperty('unsure');
  });
  it('offers the lyrics of another cut where nothing says how the video lines up with it, and not for another performance', async () => {
    sites(async () => none(), async () => none(), music(theirs, { clock: '3:40' }));
    const a: any = await find(info(), null); expect(a.none).toBe('no copy fits this video'); expect(a.offer).toMatchObject({ fit: 'hand', title: 'Paper Lanterns' }); expect(a.offer.lines).toHaveLength(12); expect(a.offer.lines[0].start).toBe(9);
    expect(await find({ ...info(), title: 'The Test Pattern - Paper Lanterns (Live)' }, null)).not.toHaveProperty('offer');
    const { marks } = { marks: marksOf(theirs.map((text) => ({ text }))) }; expect(await find(info(), null, { refused: [marks] })).not.toHaveProperty('offer');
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

describe('a video that is more than its song', () => {
  /** Somebody marked these parts of the video as not music. */
  const marked = (...parts: [number, number][]) => { const f = globalThis.fetch; vi.stubGlobal('fetch', async (u: string, o?: RequestInit) => u.includes('sponsor.ajay.app')
    // Whatever video is asked about: every id the test may be at.
    ? new Response(JSON.stringify(Array.from({ length: n + 2 }, (_, i) => ({ videoID: `v${i}`, segments: parts.map((segment) => ({ segment, category: 'music_offtopic', actionType: 'skip', videoDuration: 0 })) })))) : f(u, o)); };
  const copy = (duration: number) => async () => new Response(JSON.stringify([{ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration, syncedLyrics: lrc }]));
  const nothing = async () => none();
  it('has its lyrics moved past the scene before it', async () => {
    sites(copy(180), nothing); marked([0, 20]);
    const a: any = await find(info(), null); expect(a.found.fit).toBe('marked'); expect(a.found.lines[0].start).toBeCloseTo(30, 1);
  });
  it('and past one in the middle, with nothing over it', async () => {
    sites(copy(180), nothing); marked([25, 45]);
    const a: any = await find(info(), null), at = a.found.lines.map((l: any) => l.start); expect(at.slice(0, 5)).toEqual([10, 14, 18, 22, 46]); expect(a.found.lines[3].end).toBeLessThanOrEqual(25);
  });
  it('is believed over a copy that is as long as the video', async () => { sites(async () => new Response(JSON.stringify([200, 180].map((duration) => ({ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration, syncedLyrics: lrc })))), nothing); marked([0, 20]); const a: any = await find(info(), null); expect(a.found.lines[0].start).toBeCloseTo(30, 1); });
  it('but not for a second of silence', async () => { sites(copy(200), nothing); marked([0, 1.4]); const a: any = await find(info(), null); expect(a.found.fit).toBe('length'); expect(a.found.lines[0].start).toBe(10); });
  it('nor where the marked part is on the record', async () => { sites(copy(200), nothing); marked([0, 5]); const a: any = await find(info(), null); expect(a.found.lines[0].start).toBe(10); });
  it('is left alone when no copy is as long as what is left', async () => { sites(copy(150), nothing); marked([0, 20]); const a: any = await find(info(), null); expect(a.found).toBeUndefined(); expect(a.offer).toBeDefined(); });
  it('the site is not told which video it is', async () => { const urls: string[] = [], i = info(); vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return none(); }); await find(i, null); const u = urls.find((x) => x.includes('sponsor.ajay.app'))!; expect(new URL(u).pathname).toMatch(/\/[0-9a-f]{5}$/); expect(u).not.toContain(i.id); });
});

it('an official remix fits a copy that is one too, never the song as it was', async () => {
  const v = () => ({ ...info(), title: 'The Test Pattern - Paper Lanterns (Remix) (Official Video)' }), of = (trackName: string) => async () => new Response(JSON.stringify([{ trackName, artistName: 'The Test Pattern', duration: 200, syncedLyrics: lrc }]));
  sites(of('Paper Lanterns (Remix)'), async () => none()); expect(((await find(v(), null)) as any).found?.fit).toBe('length');
  sites(of('Paper Lanterns'), async () => none()); expect(((await find(v(), null)) as any).found).toBeUndefined();
});
