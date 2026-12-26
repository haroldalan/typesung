import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Film } from '../src/stage/record';
import { nextToSee } from '../src/stage/scout';
import { STILL } from '../src/stage/track';

describe('where the scout looks', () => {
  const words = [{ from: 10, to: 13 }, { from: 30, to: 33 }], none = (a: number) => a, before14 = (a: number, b: number) => (b < 14 ? null : a);
  it('goes to the next words, a little before them, and not where nobody sings', () => {
    expect(nextToSee(2, 40, words, none)).toBeCloseTo(9.4); expect(nextToSee(11, 40, words, none)).toBe(11); expect(nextToSee(15, 40, words, none)).toBeCloseTo(29.4);
  });
  it('leaves alone what is known, what is too far, and what is not loaded', () => {
    expect(nextToSee(2, 40, words, before14)).toBeCloseTo(29.4);
    expect(nextToSee(2, 20, words, before14)).toBeNull(); expect(nextToSee(2, 40, words, () => null)).toBeNull(); expect(nextToSee(34, 40, words, none)).toBeNull();
  });
});

describe('what is still unseen', () => {
  it('is what lies after a gap in the looks, or after the last of them', () => {
    const f = new Film(), look = (t: number) => f.add({ t, leg: 1, person: new Uint8Array(1), light: new Uint8Array(1), colours: new Uint8Array(1), faces: [], heads: [], cam: STILL, hides: true, bars: 0, sides: 0 });
    expect(f.unseen(10, 13)).toBe(10); for (const t of [10, 10.35, 10.7, 12.3, 12.65, 13]) look(t);
    expect(f.unseen(10, 13)).toBe(10.7); expect(f.unseen(12.3, 13)).toBeNull(); expect(f.unseen(12.3, 15)).toBe(13);
  });
});

/** A browser's media source, as far as it is needed here: what was given to which buffer. */
class Events { on: Record<string, (() => void)[]> = {}; addEventListener(k: string, f: () => void) { (this.on[k] ??= []).push(f); } fire(k: string) { this.on[k]?.forEach((f) => f()); } }
class FakeBuffer extends Events { got: string[] = []; updating = false; timestampOffset = 0; appendWindowStart = 0; appendWindowEnd = Infinity; buffered = { length: 0 }; appendBuffer(d: ArrayBuffer | Uint8Array) { this.got.push(new TextDecoder().decode(d as Uint8Array)); } abort() { this.got.push('abort'); } changeType(t: string) { this.got.push(t); } remove() {} }
let made: FakeSource[] = [];
class FakeSource extends Events { readyState = 'open'; duration = 0; buffers: FakeBuffer[] = []; constructor() { super(); made.push(this); } addSourceBuffer(_t: string) { const b = new FakeBuffer(); this.buffers.push(b); return b; } }
const element = () => ({ style: {}, setAttribute() {}, removeAttribute() {}, load() {}, addEventListener() {}, remove: vi.fn(), attachShadow: () => ({ append() {} }) });

describe('the film before it is shown', () => {
  const bytes = (s: string) => new TextEncoder().encode(s); let hosts: ReturnType<typeof element>[], playing: { duration: number; currentTime: number } | null, api: { on(): boolean; off(): void };
  beforeEach(async () => {
    made = []; hosts = []; playing = { duration: 200, currentTime: 0 }; vi.resetModules();
    class S extends FakeSource {} class B extends FakeBuffer {}
    S.prototype.addSourceBuffer = function () { const b = new B(); this.buffers.push(b); return b; };
    for (const k of ['appendBuffer', 'abort', 'changeType'] as const) (B.prototype as any)[k] = FakeBuffer.prototype[k];
    vi.stubGlobal('MediaSource', S); vi.stubGlobal('SourceBuffer', B);
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }));
    vi.stubGlobal('document', { createElement: () => { const e = element(); hosts.push(e); return e; }, documentElement: { append() {} } });
    api = (await import('../src/page/ahead')).ahead(() => playing as any);
  });
  const source = (duration: number) => { const m: any = new (globalThis as any).MediaSource(); m.duration = duration; return m as FakeSource; };

  it('gets every piece from the first on, in order, and the player gets them as ever', () => {
    const m = source(200), b = m.addSourceBuffer('video/mp4'); b.appendBuffer(bytes('head')); b.appendBuffer(bytes('one'));
    expect(api.on()).toBe(true); const ours = made[1]; ours.fire('sourceopen'); b.abort(); b.appendBuffer(bytes('two'));
    expect(ours.buffers[0].got).toEqual(['head', 'one', 'abort', 'two']); expect(b.got).toEqual(['head', 'one', 'abort', 'two']);
  });
  it('is a copy: the player may use its piece again', () => {
    const b = source(200).addSourceBuffer('video/webm'), piece = bytes('head'); b.appendBuffer(piece); piece.fill(65);
    api.on(); made[1].fire('sourceopen'); expect(made[1].buffers[0].got).toEqual(['head']);
  });
  it('is of the song and not of the ad or the next video, and never of the sound', () => {
    for (const [d, s] of [[15, 'ad'], [200, 'song'], [180, 'next']] as const) { const m = source(d); m.addSourceBuffer('audio/webm').appendBuffer(bytes('sound')); m.addSourceBuffer('video/mp4').appendBuffer(bytes(s)); }
    api.on(); made[3].fire('sourceopen'); expect(made[3].buffers[0].got).toEqual(['song']);
  });
  it('waits when nothing can be told yet, and begins by itself', () => {
    playing = null; const m = source(200), b = m.addSourceBuffer('video/mp4'); b.appendBuffer(bytes('head')); expect(api.on()).toBe(false);
    playing = { duration: 200, currentTime: 0 }; b.appendBuffer(bytes('one')); expect(made).toHaveLength(2);
  });
  it('lets go of everything when told to, and an error of ours never reaches the player', () => {
    const b = source(200).addSourceBuffer('video/mp4'); b.appendBuffer(bytes('head')); api.on(); made[1].fire('sourceopen');
    made[1].buffers[0].appendBuffer = () => { throw new Error('full'); }; Object.defineProperty(made[1].buffers[0], 'buffered', { get() { throw new Error('gone'); } });
    expect(() => b.appendBuffer(bytes('one'))).not.toThrow(); expect(b.got).toEqual(['head', 'one']);
    api.off(); expect(hosts[1].remove).toHaveBeenCalled(); expect(api.on()).toBe(false);
  });
});
