// What the popup asks a YouTube tab, and how it puts the answer.
import type { Settings } from '../content/settings';

export type FromPopup = { type: 'status' } | { type: 'sure' } | { type: 'ours' } | { type: 'again' };
export interface Status {
  /** A video's own page. */ video: boolean; /** The page has said what is playing. */ known: boolean;
  /** Looks like a song, or the listener said so. */ song: boolean;
  searching: boolean; found: { title: string; artist: string; from: string | null } | null;
  /** Looked up, and nothing. */ none: boolean; /** Its lyrics are there; where it begins is for the listener to say. */ nearly?: boolean; unsure: boolean; refused: boolean;
  /** A lyric video, left with its own words. */ own: boolean;
}
export interface Said { head: string; more?: string; act?: { say: string; send: FromPopup['type'] } }

/** `st` null: the page doesn't answer; it was open before the extension was. */
export function say(st: Status | null, s: Pick<Settings, 'on' | 'agreed'>): Said {
  if (!st) return { head: 'Reload this page to start.' };
  if (!st.video) return { head: 'Play a song on YouTube and its lyrics appear in the video.' };
  if (!s.on) return { head: 'Switched off.' };
  if (!st.known) return { head: 'Looking at this video\u2026' };
  if (!st.song) return { head: 'This doesn\u2019t look like a song.', act: { say: 'It is a song', send: 'sure' } };
  if (st.own) return { head: 'This video already has lyrics.', act: { say: 'Show ours anyway', send: 'ours' } };
  if (!s.agreed) return { head: 'One question first.', more: 'It\u2019s in the video, at the bottom right.' };
  if (st.found) return { head: st.found.title, more: `${st.found.artist ? `${st.found.artist}\n` : ''}${st.found.from ? `Lyrics from ${st.found.from}` : 'Lyrics from the video\u2019s own captions'}` };
  if (st.searching || !st.none) return { head: 'Looking for lyrics\u2026' };
  if (st.nearly) return { head: 'This video is cut differently from the song.', more: 'Set where the song begins with the lyrics button in the player.' };
  return { head: st.unsure ? 'The lyrics sites aren\u2019t answering.' : st.refused ? 'No other lyrics fit this video.' : 'No lyrics that fit this video.', act: { say: 'Search again', send: 'again' } };
}
