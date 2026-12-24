import type { Line } from '../stage/types';

export interface CaptionTrack { id: string; lang: string; auto: boolean }
/** What the page says about the video. */
export interface VideoInfo {
  id: string; title: string; author: string; seconds: number;
  category: string | null; live: boolean;
  /** YouTube marks the channel as an artist's own. */
  artistChannel: boolean;
  /** The page has said whose channel it is. */
  ownerKnown?: boolean;
  captions: CaptionTrack[];
}
export interface Caption { start: number; end: number; text: string; /** When each word is said, where the captions know. */ words?: { start: number; text: string }[] }

export interface Credit { name: string; url: string; by?: string; byUrl?: string }
export interface Found {
  title: string; artist: string;
  lines: Line[];
  /** How the times are known to fit this video. */
  fit: 'video' | 'aligned' | /** By what SponsorBlock's volunteers marked as not music. */ 'marked' | 'length' | 'captions' | 'captions-text' | /** The listener said where it begins. */ 'hand';
  credit: Credit | null;
}
export type Answer = { found: Found; /** A site did not answer: another copy may be better. */ unsure?: boolean } | { needsCaptions: true } | { /** How the video lines up with its song, if YouTube Music will say. */ needsAlign: true } | { none: string; /** The song's lyrics all the same, timed to another cut: only where it begins is not known. */ offer?: Found; /** A site did not answer: worth asking again. */ unsure?: boolean };
