import { afterEach, describe, expect, it, vi } from 'vitest';
import { find, PATIENCE } from '../src/background/find';
import type { VideoInfo } from '../src/shared/video';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
let n = 0;
const info = (): VideoInfo => ({ id: `v${n++}`, title: 'The Test Pattern - Paper Lanterns (Official Video)', author: 'The Test Pattern', seconds: 200, category: 'Music', live: false, artistChannel: true, captions: [] });
const lrc = Array.from({ length: 12 }, (_, i) => `[00:${String(10 + i * 4).padStart(2, '0')}.00] paper lantern number ${i}`).join('\n');
const has = () => new Response(JSON.stringify([{ trackName: 'Paper Lanterns', artistName: 'The Test Pattern', duration: 200, syncedLyrics: lrc }]));
const none = () => new Response('', { status: 404 });
/** Sites that answer as told: at once, or never. */
const sites = (lrclib: () => Promise<Response>, unison: () => Promise<Response>) => vi.stubGlobal('fetch', (u: string) => (u.includes('lrclib') ? lrclib() : unison()));
const never = () => new Promise<Response>(() => {});

describe('looking a song up', () => {
  it('does not wait on a site that hangs once another has the song', async () => {
    vi.useFakeTimers(); sites(async () => has(), never);
    let answer: any = null; void find(info(), null).then((a) => (answer = a));
    await vi.advanceTimersByTimeAsync(PATIENCE - 50); expect(answer).toBeNull();
    await vi.advanceTimersByTimeAsync(100); expect(answer.found.lines.length).toBe(12); expect(answer.unsure).toBe(true);
  });
  it('waits for nobody when everybody has answered', async () => {
    vi.useFakeTimers(); sites(async () => has(), async () => none());
    let answer: any = null; void find(info(), null).then((a) => (answer = a));
    await vi.advanceTimersByTimeAsync(1); expect(answer.found.lines.length).toBe(12); expect(answer.unsure).toBeUndefined();
  });
  it('keeps waiting while nobody has it yet', async () => {
    vi.useFakeTimers(); let give!: (r: Response) => void;
    sites(() => new Promise((r) => { give = r; }), async () => none());
    let answer: any = null; void find(info(), null).then((a) => (answer = a));
    await vi.advanceTimersByTimeAsync(PATIENCE * 3); expect(answer).toBeNull();
    give(has()); await vi.advanceTimersByTimeAsync(PATIENCE + 10); expect(answer?.found?.lines.length).toBe(12);
  });
});
