// What the page is told about a video's lyrics: found just now, or kept from the last time it played.
import { find } from './find';
import { sameWords, type Marks } from '../shared/refused';
import type { Answer, Caption, VideoInfo } from '../shared/video';
import type { Align } from '../shared/align';

export interface Question {
  info: VideoInfo;
  captions?: { own: Caption[] | null; auto: boolean; sung: boolean; lang: string; unread?: boolean } | null;
  /** How the video lines up with its song's release. 'ask': the page can find out. Left out: it is not to be asked. */
  align?: Align | 'ask' | null;
  /** The words are up; only their timing is in question. */
  check?: boolean;
  /** Don't answer from what was kept: the listener refused it, or took that back. */
  again?: boolean;
  /** Ask the sites once more, whatever they said a moment ago. */
  fresh?: boolean;
  refused?: Marks[];
  /** The listener says it is a song, whatever it looks like. */
  sure?: boolean;
}
export interface Kept { at: number; answer: Answer }
export interface Store { get(id: string): Promise<Kept | undefined>; set(id: string, k: Kept): Promise<void>; drop(id: string): Promise<void> }

const DAY = 86_400_000;

export async function answer(q: Question, store: Store, look: typeof find = find, now = Date.now()): Promise<Answer & { kept?: boolean }> {
  let kept = await store.get(q.info.id);
  // Refused, and the page left before anything else was found: what was kept is still the refused copy.
  if (kept && 'found' in kept.answer) { const { lines } = kept.answer.found; if (q.refused?.some((m) => sameWords(m, lines))) kept = undefined; }
  // Found: kept for a month. Not found: asked again after a day.
  if (!q.check && !q.again && !q.fresh && kept && now - kept.at < ('found' in kept.answer ? 30 : 1) * DAY) return { ...kept.answer, kept: true };
  const got = await look(q.info, q.captions ?? null, { refused: q.refused, fresh: q.fresh, sure: q.sure, align: q.align }).catch((e): Answer => ({ none: `failed: ${e?.message ?? e}`, unsure: true }));
  if ('needsCaptions' in got || 'needsAlign' in got) return got;
  if ('unsure' in got) {
    // The sites can't be reached: lyrics from before, past their month, are better than none. Never ones just refused.
    if (q.again) await store.drop(q.info.id);
    else if ('none' in got && kept && 'found' in kept.answer) return { ...kept.answer, kept: true };
    return got;
  }
  await store.set(q.info.id, { at: now, answer: got });
  return got;
}
