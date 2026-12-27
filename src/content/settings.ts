import type { Look } from '../stage/types';
import type { Main } from '../stage/mainline';
import type { Marks } from '../shared/refused';
import { packed, unpacked, type Film } from '../stage/record';
export interface Settings { on: boolean; /** The listener was told what is sent to find lyrics, and said yes. Until then nothing is. */ agreed: boolean; look: 'auto' | Look; /** Which writing of a line in another script is large. */ main: Main; /** The other one, small beneath it. */ readings: boolean; /** Words may stand partly behind people; or they keep clear of them. */ behind: boolean; /** Ask YouTube Music, with the listener's sign-in, how a video lines up with its song. */ exact: boolean }
/** The test build has said yes already: its tools have nobody to press the button. */
export const DEFAULTS: Settings = { on: true, agreed: import.meta.env.MODE === 'devkit', look: 'auto', main: 'original', readings: true, behind: true, exact: true };
export async function load(): Promise<Settings> { return { ...DEFAULTS, ...((await chrome.storage.sync.get('settings')).settings ?? {}) }; }
export const save = (s: Settings) => chrome.storage.sync.set({ settings: s });
export async function nudgeOf(id: string): Promise<number> { return ((await chrome.storage.local.get(`nudge:${id}`))[`nudge:${id}`] as number) ?? 0; }
export const saveNudge = (id: string, v: number) => (v ? chrome.storage.local.set({ [`nudge:${id}`]: v }) : chrome.storage.local.remove(`nudge:${id}`));
/** What the listener refused for this video: lyrics that are not its own. */
export async function refusedOf(id: string): Promise<Marks[]> { return ((await chrome.storage.local.get(`refused:${id}`))[`refused:${id}`] as Marks[]) ?? []; }
export const saveRefused = (id: string, v: Marks[]) => (v.length ? chrome.storage.local.set({ [`refused:${id}`]: v }) : chrome.storage.local.remove(`refused:${id}`));
/** Lyric videos the listener wants our words on all the same. */
export async function oursOn(id: string): Promise<boolean> { return !!(await chrome.storage.local.get(`ours:${id}`))[`ours:${id}`]; }
export const saveOurs = (id: string, on: boolean) => (on ? chrome.storage.local.set({ [`ours:${id}`]: true }) : chrome.storage.local.remove(`ours:${id}`));
/** Has the video its lyrics in the picture? What the listener said, or `seen`: the extension is sure enough by itself (likely() in src/stage/painted.ts); or null. (`true`, from before they were asked, was only a guess.) */
export async function paintedOn(id: string): Promise<'yes' | 'no' | 'seen' | null> { const v = (await chrome.storage.local.get(`painted:${id}`))[`painted:${id}`]; return v === 'yes' || v === 'no' || v === 'seen' ? v : null; }
export const savePainted = (id: string, said: 'yes' | 'no' | 'seen') => chrome.storage.local.set({ [`painted:${id}`]: said });
/** How far the video runs behind the song, s, where the listener said where it begins. */
export async function handOf(id: string): Promise<number | null> { return ((await chrome.storage.local.get(`hand:${id}`))[`hand:${id}`] as number) ?? null; }
export const saveHand = (id: string, v: number | null) => (v !== null ? chrome.storage.local.set({ [`hand:${id}`]: v }) : chrome.storage.local.remove(`hand:${id}`));
/** Songs with a beat to move to, heard when they last played (src/stage/ears.ts). */
export async function dancesTo(id: string): Promise<boolean> { return !!(await chrome.storage.local.get(`dance:${id}`))[`dance:${id}`]; }
export const saveDance = (id: string) => chrome.storage.local.set({ [`dance:${id}`]: true });
/** Videos the listener said are songs, though they don't look like one. */
export async function sureOf(id: string): Promise<boolean> { return !!(await chrome.storage.local.get(`song:${id}`))[`song:${id}`]; }
export const saveSure = (id: string) => chrome.storage.local.set({ [`song:${id}`]: true });
/** What was seen of a video, for the next time it plays: the last watched stay, as many as there is room for. */
const ROOM = 6_000_000;
type Shelf = { id: string; size: number }[];
export async function filmOf(id: string): Promise<Film | null> { const s = (await chrome.storage.local.get(`film:${id}`))[`film:${id}`]; if (typeof s !== 'string') return null; try { return await unpacked(s); } catch { return null; } }
export async function saveFilm(id: string, film: Film): Promise<void> {
  film.fresh = false;
  const text = await packed(film), { films = [] } = (await chrome.storage.local.get('films')) as { films?: Shelf }, shelf = [{ id, size: text.length }, ...films.filter((f) => f.id !== id)];
  if (text.length > ROOM / 3) return;
  let all = 0; const stay = shelf.filter((f) => (all += f.size) <= ROOM), go = shelf.filter((f) => !stay.includes(f));
  if (go.length) await chrome.storage.local.remove(go.map((f) => `film:${f.id}`));
  await chrome.storage.local.set({ [`film:${id}`]: text, films: stay });
}
