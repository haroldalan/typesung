import { DIARY } from '../src/shared/diary';
import { markTab, startToolbar } from '../src/background/toolbar';
import { answer, type Kept, type Question, type Store } from '../src/background/answers';

/** Goes up when songs are matched better: what was kept before, "none" above all, is asked again. */
const KEEP = 'v12:';
const store: Store = {
  async get(id) { return (await chrome.storage.local.get(KEEP + id))[KEEP + id] as Kept | undefined; },
  async set(id, k) { await tidy(); await chrome.storage.local.set({ [KEEP + id]: k }); },
  async drop(id) { await chrome.storage.local.remove(KEEP + id); },
};
export default defineBackground(() => {
  startToolbar();
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (m?.type === 'here') { markTab(sender); return; }
    // Test build: into Chrome's own log, where tools/live/try.mjs reads it.
    if (DIARY && m?.type === 'note') { console.log(`diary ${JSON.stringify(m)}`); return; }
    if (m?.type !== 'find') return;
    answer(m as Question, store).then(reply, (e) => reply({ none: `failed: ${e?.message ?? e}`, unsure: true }));
    return true;
  });
});
/** Never more than 300 songs kept: the oldest go. */
async function tidy() {
  const all = await chrome.storage.local.get(null);
  const songs = Object.entries(all).filter(([k]) => k.startsWith(KEEP)) as [string, { at: number }][];
  if (songs.length > 300) await chrome.storage.local.remove(songs.sort((a, b) => a[1].at - b[1].at).slice(0, 60).map(([k]) => k));
}
