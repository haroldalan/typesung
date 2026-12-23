// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { Controls, type View } from '../src/content/controls';
import { DEFAULTS, type Settings } from '../src/content/settings';

const open = (settings: Settings) => {
  const set = vi.fn(), player = document.createElement('div');
  document.body.replaceChildren(player);
  const view: View = { settings, found: null, nudge: 0, why: null, unsure: false, searching: false, refused: 0, look: 'bold' };
  new Controls({ set, nudge() {}, refuse() {}, undo() {}, search() {} }, () => view).ask(player);
  const root = () => player.querySelector('.lv-panel')?.shadowRoot ?? null;
  return { set, root, press: (k: string) => root()!.querySelector<HTMLElement>(`[data-k="${k}"]`)!.click() };
};
beforeEach(() => { vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ short_name: 'Typesung' }) } }); });

it('a new listener has not agreed to anything', () => expect(DEFAULTS.agreed).toBe(false));
it('says what is sent and to whom before it asks', () => {
  const said = open(DEFAULTS).root()!.querySelector('[role=dialog]')!.textContent!;
  for (const w of ['title', 'artist', 'ID', 'YouTube Music', 'LRCLIB', 'Unison']) expect(said).toContain(w);
});
it('only "Turn on" agrees', () => {
  const yes = open(DEFAULTS); yes.press('yes');
  expect(yes.set).toHaveBeenCalledWith({ on: true, agreed: true }); expect(yes.root()).toBeNull();
  const no = open(DEFAULTS); no.press('no');
  expect(no.set).toHaveBeenCalledWith({ on: false }); expect(no.root()).toBeNull();
});
it('is asked once: afterwards the usual panel opens', () => expect(open({ ...DEFAULTS, agreed: true }).root()!.querySelector('[data-k=on]')).not.toBeNull());
