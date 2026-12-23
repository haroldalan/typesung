// The toolbar button opens the popup on YouTube. From any other tab it goes to YouTube first: the tab
// that is playing, else the one used last, else a new one. The way is Singable's: the manifest declares
// no popup (wxt.config.ts), so a click elsewhere reaches onClicked, and each YouTube page asks for the
// popup on its own tab as it loads. No "tabs" permission, and nothing watches other tabs.
const YOUTUBE = 'https://www.youtube.com/', POPUP = 'popup.html';
type Tab = Partial<Pick<chrome.tabs.Tab, 'id' | 'windowId' | 'audible' | 'url'>> & { lastAccessed?: number };

export function tabToShow<T extends Tab>(tabs: T[]): T | null {
  const rank = (t: T) => (t.audible ? 1e15 : 0) + (t.lastAccessed ?? 0);
  return tabs.filter((t) => t.id !== undefined).reduce<T | null>((best, t) => (!best || rank(t) > rank(best) ? t : best), null);
}
export function markTab(sender: chrome.runtime.MessageSender): void {
  if (sender.tab?.id !== undefined && sender.url?.startsWith(YOUTUBE)) void chrome.action.setPopup({ tabId: sender.tab.id, popup: POPUP }).catch(() => {});
}
/** Set and opened without waiting in between; where it can't be opened from here, the next click does. */
async function popupOn(tabId: number, windowId?: number) {
  const set = chrome.action.setPopup({ tabId, popup: POPUP });
  await Promise.allSettled([set, chrome.action.openPopup?.(windowId === undefined ? undefined : { windowId })]);
}
export async function pressed(tab: Tab): Promise<void> {
  if (tab.id !== undefined && tab.url?.startsWith(YOUTUBE)) return popupOn(tab.id, tab.windowId);
  const found = tabToShow(await chrome.tabs.query({ url: `${YOUTUBE}*` }));
  if (found?.id !== undefined) await chrome.tabs.update(found.id, { active: true });
  const go = found ?? (await chrome.tabs.create({ url: YOUTUBE }));
  if (go.windowId !== undefined && go.windowId !== tab.windowId) await chrome.windows.update(go.windowId, { focused: true });
  if (go.id !== undefined) await popupOn(go.id, go.windowId);
}
export const startToolbar = () => chrome.action.onClicked.addListener((tab) => void pressed(tab).catch((e) => console.warn('[lyric video] toolbar button:', e)));
