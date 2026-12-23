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
  fit: 'video' | 'length' | 'captions' | 'captions-text';
  credit: Credit | null;
}
export type Answer = { found: Found; /** A site did not answer: another copy may be better. */ unsure?: boolean } | { needsCaptions: true } | { none: string; /** A site did not answer: worth asking again. */ unsure?: boolean };
