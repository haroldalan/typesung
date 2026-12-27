// What the extension keeps in the browser, for the popup's Storage: how much there is, and clearing it.

/** Kept only to save asking or looking again: lyrics found (under whatever version of the matching), maps of films, songs with a beat, films seen to have their own lyrics, and that this device is slow. Everything else is what the listener said. */
export const isCache = (key: string, value: unknown) => /^(v\d+|film|dance):/.test(key) || key === 'films' || key === 'matte:slow' || (key.startsWith('painted:') && value !== 'yes' && value !== 'no');

/** Bytes these take, near enough: Firefox has not always been able to say. */
const bytes = (all: object) => new Blob(Object.entries(all).map(([k, v]) => k + JSON.stringify(v))).size;
export const sized = (b: number) => (b === 0 ? 'empty' : b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** What the listener chose and said, and what was kept to save time. */
export async function kept(): Promise<{ said: number; cache: number }> {
  const [sync, local] = await Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get(null)]), of = (cache: boolean) => Object.fromEntries(Object.entries(local).filter(([k, v]) => isCache(k, v) === cache));
  return { said: bytes(sync) + bytes(of(false)), cache: bytes(of(true)) };
}
export async function clearCache(): Promise<void> {
  const go = Object.entries(await chrome.storage.local.get(null)).filter(([k, v]) => isCache(k, v)).map(([k]) => k);
  if (go.length) await chrome.storage.local.remove(go);
}
/** Everything, the listener's yes among it. The settings first: open videos hear of it and forget too (session.ts), so none of them writes back what is cleared next. */
export async function resetAll(): Promise<void> { await chrome.storage.sync.clear(); await chrome.storage.local.clear(); }
