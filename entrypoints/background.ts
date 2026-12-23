import { find } from '../src/background/find';
import type { Answer } from '../src/shared/video';

const KEEP = 'v1:';
export default defineBackground(() => {
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (m?.type !== 'find') return;
    (async () => {
      const key = KEEP + m.info.id;
      const kept = (await chrome.storage.local.get(key))[key] as { at: number; answer: Answer } | undefined;
      // Found: kept for a month. Not found: asked again after a day.
      if (!m.check && kept && Date.now() - kept.at < ('found' in kept.answer ? 30 : 1) * 86_400_000) return reply({ ...kept.answer, kept: true });
      const answer = await find(m.info, m.captions ?? null);
      if (!('needsCaptions' in answer) && !('unsure' in answer)) { await tidy(); await chrome.storage.local.set({ [key]: { at: Date.now(), answer } }); }
      reply(answer);
    })().catch((e) => reply({ none: `failed: ${e?.message ?? e}` }));
    return true;
  });
});
/** Never more than 300 songs kept: the oldest go. */
async function tidy() {
  const all = await chrome.storage.local.get(null);
  const songs = Object.entries(all).filter(([k]) => k.startsWith(KEEP)) as [string, { at: number }][];
  if (songs.length > 300) await chrome.storage.local.remove(songs.sort((a, b) => a[1].at - b[1].at).slice(0, 60).map(([k]) => k));
}
