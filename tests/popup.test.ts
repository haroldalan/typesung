import { afterEach, describe, expect, it, vi } from 'vitest';
import { say, type Status } from '../src/shared/status';
import { pressed, tabToShow } from '../src/background/toolbar';

const st = (o: Partial<Status> = {}): Status => ({ video: true, known: true, song: true, searching: false, found: null, none: false, unsure: false, refused: false, own: false, ...o });
const yes = { on: true, agreed: true };
describe('what the popup says', () => {
  it('names the song and where its lyrics are from', () => { const s = say(st({ found: { title: 'Paper Lanterns', artist: 'The Test Pattern', from: 'Somebody via YouTube Music' } }), yes); expect(s.head).toBe('Paper Lanterns'); expect(s.more).toBe('The Test Pattern\nLyrics from Somebody via YouTube Music'); });
  it('offers to look up what does not look like a song', () => expect(say(st({ song: false }), yes).act?.send).toBe('sure'));
  it('tells nothing found from nobody answering', () => { expect(say(st({ none: true }), yes)).toMatchObject({ head: 'No lyrics that fit this video.', act: { send: 'again' } }); expect(say(st({ none: true, unsure: true }), yes).head).toContain('answering'); });
  it('sends a new listener to the question in the video, and asks nothing for them', () => { const s = say(st(), { on: true, agreed: false }); expect(s.head).toBe('One question first.'); expect(s.act).toBeUndefined(); });
  it('leaves a lyric video its own words, and asks a new listener nothing there', () => { for (const agreed of [true, false]) expect(say(st({ own: true }), { on: true, agreed })).toEqual({ head: 'This video already has lyrics.', act: { say: 'Show ours anyway', send: 'ours' } }); });
  it('has words for a page that cannot answer, a page without a video, and off', () => { expect(say(null, yes).head).toContain('Reload'); expect(say(st({ video: false }), yes).head).toContain('Play a song'); expect(say(st({ found: { title: 'x', artist: '', from: null } }), { on: false, agreed: true }).head).toBe('Switched off.'); });
});

describe('the toolbar button', () => {
  afterEach(() => vi.unstubAllGlobals());
  const browser = (tabs: object[]) => { const c = { action: { setPopup: vi.fn(async () => {}), openPopup: vi.fn(async () => {}) }, tabs: { query: vi.fn(async () => tabs), update: vi.fn(async () => {}), create: vi.fn(async () => ({ id: 99, windowId: 1 })) }, windows: { update: vi.fn(async () => {}) } }; vi.stubGlobal('chrome', c); return c; };
  it('opens on the YouTube tab it was pressed on', async () => { const c = browser([]); await pressed({ id: 4, windowId: 1, url: 'https://www.youtube.com/watch?v=x' }); expect(c.action.setPopup).toHaveBeenCalledWith({ tabId: 4, popup: 'popup.html' }); expect(c.action.openPopup).toHaveBeenCalled(); expect(c.tabs.query).not.toHaveBeenCalled(); });
  it('goes to the tab that is playing, in its own window', async () => { const c = browser([{ id: 5, windowId: 1, lastAccessed: 9 }, { id: 6, windowId: 2, audible: true, lastAccessed: 1 }]); await pressed({ id: 1, windowId: 1, url: undefined }); expect(c.tabs.update).toHaveBeenCalledWith(6, { active: true }); expect(c.windows.update).toHaveBeenCalledWith(2, { focused: true }); });
  it('opens YouTube when there is none', async () => { const c = browser([]); await pressed({ id: 1, windowId: 1 }); expect(c.tabs.create).toHaveBeenCalled(); expect(c.action.setPopup).toHaveBeenCalledWith({ tabId: 99, popup: 'popup.html' }); });
  it('prefers the tab used last when none is playing', () => expect(tabToShow([{ id: 1, lastAccessed: 3 }, { id: 2, lastAccessed: 8 }])?.id).toBe(2));
});
