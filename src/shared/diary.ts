// What happened, for the test build only: the shipping build writes nothing and keeps none of this.
export const DIARY = import.meta.env.MODE === 'devkit';
export function note(what: string, more: object = {}): void {
  if (!DIARY) return;
  try { chrome.runtime.sendMessage({ type: 'note', at: new Date().toISOString(), what, ...more }).catch(() => {}); } catch { /* the extension was reloaded under this page */ }
}
