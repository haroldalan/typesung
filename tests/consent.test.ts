// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { Controls, type View } from '../src/content/controls';
import { DEFAULTS, type Settings } from '../src/content/settings';

const open = (settings: Settings) => {
  const set = vi.fn(), player = document.createElement('div');
  document.body.replaceChildren(player);
  const view: View = { settings, found: null, nudge: 0, why: null, unsure: false, searching: false, refused: 0, look: 'bold', written: false, asks: false, ours: false, nearly: null };
  new Controls({ set, nudge() {}, refuse() {}, undo() {}, search() {}, ours() {}, theirs() {}, bare() {}, begin() {}, redo() {} }, () => view).ask(player);
  const root = () => player.querySelector('.lv-panel')?.shadowRoot ?? null;
  return { set, root, press: (k: string) => root()!.querySelector<HTMLElement>(`[data-k="${k}"]`)!.click() };
};
beforeEach(() => { vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ short_name: 'Typesung' }) } }); });

it('a new listener has not agreed to anything', () => expect(DEFAULTS.agreed).toBe(false));
it('says what is sent and to whom before it asks', () => {
  const said = open(DEFAULTS).root()!.querySelector('[role=dialog]')!.textContent!;
  for (const w of ['title', 'artist', 'ID', 'YouTube Music', 'LRCLIB', 'Unison', 'SponsorBlock', 'length', 'a server run by its maker', 'NetEase Cloud Music', 'your sign-in', 'Exact timing']) expect(said).toContain(w);
});
it('only "Turn on" agrees', () => {
  const yes = open(DEFAULTS); yes.press('yes');
  expect(yes.set).toHaveBeenCalledWith({ on: true, agreed: true }); expect(yes.root()).toBeNull();
  const no = open(DEFAULTS); no.press('no');
  expect(no.set).toHaveBeenCalledWith({ on: false }); expect(no.root()).toBeNull();
});
it('is asked once: afterwards the usual panel opens', () => expect(open({ ...DEFAULTS, agreed: true }).root()!.querySelector('[data-k=on]')).not.toBeNull());
it('the open panel is drawn again only when what it shows has changed', () => {
  const player = document.createElement('div'); document.body.replaceChildren(player);
  let view: View = { settings: { ...DEFAULTS, agreed: true }, found: null, nudge: 0, why: null, unsure: false, searching: true, refused: 0, look: 'bold', written: false, asks: false, ours: false, nearly: null };
  const c = new Controls({ set() {}, nudge() {}, refuse() {}, undo() {}, search() {}, ours() {}, theirs() {}, bare() {}, begin() {}, redo() {} }, () => view); c.ask(player);
  const panel = () => player.querySelector('.lv-panel')!.shadowRoot!.querySelector('.p')!, first = panel();
  // As the mouse comes and goes: the same things, asked for again.
  view = { ...view, settings: { ...view.settings } }; c.refresh(); c.refresh(); expect(panel()).toBe(first);
  view = { ...view, searching: false, why: 'no lyrics found' }; c.refresh(); expect(panel()).not.toBe(first); expect(panel().textContent).toContain('No lyrics that fit');
  c.close(); c.ask(player); expect(panel().textContent).toContain('No lyrics that fit');
});
it('a lyric video is left alone, and ours are a press away', () => {
  const player = document.createElement('div'); document.body.replaceChildren(player);
  let view: View = { settings: DEFAULTS, found: null, nudge: 0, why: null, unsure: false, searching: false, refused: 0, look: 'bold', written: true, asks: false, ours: false, nearly: null };
  const ours = vi.fn(), c = new Controls({ set() {}, nudge() {}, refuse() {}, undo() {}, search() {}, ours, theirs() {}, bare() {}, begin() {}, redo() {} }, () => view); c.ask(player);
  const root = player.querySelector('.lv-panel')!.shadowRoot!, press = (k: string) => root.querySelector<HTMLElement>(`[data-k=${k}]`)!.click();
  // Nothing is looked up for it, so nothing is asked either, even of a new listener.
  expect(root.textContent).toContain('This video already has lyrics.'); expect(root.querySelector('[data-k=yes]')).toBeNull();
  press('ours'); expect(ours).toHaveBeenLastCalledWith(true);
  // Asked for: now there is something to send, and the question comes first.
  view = { ...view, ours: true }; c.refresh(); expect(root.querySelector('[data-k=yes]')).not.toBeNull();
  view = { ...view, settings: { ...DEFAULTS, agreed: true }, why: 'no lyrics found' }; c.refresh(); press('theirs'); expect(ours).toHaveBeenLastCalledWith(false);
});
it('a song cut differently asks where it begins, by any line of it', () => {
  const player = document.createElement('div'); document.body.replaceChildren(player);
  const lines = ['paper lanterns', 'over the harbour'].map((text, i) => ({ start: i * 4, end: i * 4 + 3, text, words: null, repeats: 1 }));
  const view: View = { settings: { ...DEFAULTS, agreed: true }, found: null, nudge: 0, why: 'no copy fits this video', unsure: false, searching: false, refused: 0, look: 'bold', written: false, asks: false, ours: false, nearly: { title: 't', artist: 'a', lines, fit: 'hand', credit: null } };
  const begin = vi.fn(), c = new Controls({ set() {}, nudge() {}, refuse() {}, undo() {}, search() {}, ours() {}, theirs() {}, bare() {}, begin, redo() {} }, () => view); c.ask(player);
  const root = player.querySelector('.lv-panel')!.shadowRoot!, press = (k: string) => root.querySelector<HTMLElement>(`[data-k=${k}]`)!.click();
  expect(root.textContent).toContain('paper lanterns'); press('now'); expect(begin).toHaveBeenLastCalledWith(0);
  press('next'); expect(root.textContent).toContain('over the harbour'); press('now'); expect(begin).toHaveBeenLastCalledWith(1);
});
it('words that may be in the film already are asked about, and ours stay up meanwhile', () => {
  const player = document.createElement('div'); document.body.replaceChildren(player);
  const found = { title: 't', artist: 'a', lines: [{ start: 0, end: 3, text: 'paper lanterns', words: null, repeats: 1 }], fit: 'length' as const, credit: null };
  let view: View = { settings: { ...DEFAULTS, agreed: true }, found, nudge: 0, why: null, unsure: false, searching: false, refused: 0, look: 'bold', written: false, asks: false, ours: false, nearly: null };
  const theirs = vi.fn(), bare = vi.fn(), c = new Controls({ set() {}, nudge() {}, refuse() {}, undo() {}, search() {}, ours() {}, theirs, bare, begin() {}, redo() {} }, () => view); c.ask(player);
  const root = player.querySelector('.lv-panel')!.shadowRoot!, press = (k: string) => root.querySelector<HTMLElement>(`[data-k=${k}]`)!.click();
  expect(root.textContent).toContain('Already in the video?'); expect(root.querySelector('[data-k=bare]')).toBeNull();
  view = { ...view, asks: true }; c.refresh();
  expect(root.textContent).toContain('Does this video already show its lyrics?'); expect(root.textContent).not.toContain('Already in the video?');
  press('bare'); expect(bare).toHaveBeenCalledOnce(); expect(theirs).not.toHaveBeenCalled(); press('its'); expect(theirs).toHaveBeenCalledOnce();
});
