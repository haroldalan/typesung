export interface Word { text: string; start: number; end: number }

/** A line of the song, in seconds of the video's own clock. */
export interface Line {
  start: number;
  /** When the singing of it is over (best known). */
  end: number;
  text: string;
  /** Its words when the source timed them one by one; null when only the line is timed. */
  words: Word[] | null;
  /** How it is read, for scripts the listener may not read. */
  romanized?: string | null;
  /** As cast for the stage (mainline.ts): what stands small beneath, the words that time it, and the words as sung when others are shown. */
  under?: string; underWords?: Word[] | null; said?: string;
  /** How many times the song sings this line: hooks and choruses repeat. */
  repeats: number;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  lines: Line[];
  /** 'film': a video with pictures of its own. 'still': a cover or static card. 'written': words are already in the picture. */
  picture: 'film' | 'still' | 'written';
}

export type Look = 'bold' | 'cinema' | 'dream';
