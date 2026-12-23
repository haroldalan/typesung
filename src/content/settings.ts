import type { Look } from '../stage/types';
import type { Marks } from '../shared/refused';
export interface Settings { on: boolean; look: 'auto' | Look; readings: boolean }
export const DEFAULTS: Settings = { on: true, look: 'auto', readings: true };
export async function load(): Promise<Settings> { return { ...DEFAULTS, ...((await chrome.storage.sync.get('settings')).settings ?? {}) }; }
export const save = (s: Settings) => chrome.storage.sync.set({ settings: s });
export async function nudgeOf(id: string): Promise<number> { return ((await chrome.storage.local.get(`nudge:${id}`))[`nudge:${id}`] as number) ?? 0; }
export const saveNudge = (id: string, v: number) => (v ? chrome.storage.local.set({ [`nudge:${id}`]: v }) : chrome.storage.local.remove(`nudge:${id}`));
/** What the listener refused for this video: lyrics that are not its own. */
export async function refusedOf(id: string): Promise<Marks[]> { return ((await chrome.storage.local.get(`refused:${id}`))[`refused:${id}`] as Marks[]) ?? []; }
export const saveRefused = (id: string, v: Marks[]) => (v.length ? chrome.storage.local.set({ [`refused:${id}`]: v }) : chrome.storage.local.remove(`refused:${id}`));
