// NetEase Cloud Music: synced lyrics for songs nobody else has, new anime and J-pop above all (Singable's benchmark of
// 381 songs, 2026-12-19: 17 of the 21 that YouTube Music, Unison and LRCLIB all lacked). The last place asked.
//
// Through the server Singable has for it (its server/src/lyrics.ts): NetEase answers no browser extension. The server is
// told a title, an artist and a length, and sends back NetEase's songs within 3 s of that length, no instrumentals, the
// singer's own first. Which of them is the song is decided here, as for every other source.
import { parseLrc } from './lrc';

export const SERVER = 'https://spotify-karaoke-translate.uno-worker.workers.dev';
/** The server gives up on NetEase before this. */
const PATIENT = 12_000;

export interface Candidate { title: string; artist: string; seconds: number; lines: { start: number; text: string }[] }

/** Who wrote and played it, which NetEase puts among the lines: a job, then a colon. */
const CREDIT = /^\s*(作词|作詞|作曲|编曲|編曲|词|詞|曲|制作人|製作人|监制|監製|制作|製作|出品|发行|發行|企划|企劃|策划|策劃|统筹|統籌|混音|母带|母帶|录音|錄音|和声|和聲|吉他|贝斯|貝斯|鼓|键盘|鍵盤|弦乐|弦樂|op|sp|lyrics?|lyricist|composer|composed|written|arranged|arranger|arrangement|producer|produced|mix(?:ed|ing)?|master(?:ed|ing)?|vocals?)(?:\s+by)?\s*[:：]/i;

/** The lines sung, with their times; null when what is left isn't timed lyrics. */
export function sungIn(lrc: string): Candidate['lines'] | null {
  const lines = parseLrc(lrc).filter((l) => !CREDIT.test(l.text)).map((l) => ({ start: l.startMs / 1000, text: l.text })), sung = lines.filter((l) => l.text);
  // Blank lines before the first one sung are spacing, not a pause.
  return sung.length >= 4 && sung.some((l) => l.start > 0) ? lines.slice(lines.indexOf(sung[0])) : null;
}

/** NetEase's songs of that name and length. Throws when it can't be asked: that is not "none". */
export async function netease(title: string, artist: string, seconds: number): Promise<Candidate[]> {
  const r = await fetch(`${SERVER}/v1/lyrics?${new URLSearchParams({ title: title.slice(0, 300), artist: artist.slice(0, 300), duration: String(Math.round(seconds)) })}`, { credentials: 'omit', signal: AbortSignal.timeout(PATIENT) });
  if (!r.ok) throw new Error(`NetEase ${r.status}`);
  const { candidates } = (await r.json()) as { candidates?: unknown };
  return (Array.isArray(candidates) ? candidates : []).flatMap((c: any) => {
    const lines = typeof c?.lrc === 'string' ? sungIn(c.lrc) : null;
    return lines && typeof c.title === 'string' && typeof c.artist === 'string' && typeof c.durationS === 'number' ? [{ title: c.title, artist: c.artist, seconds: c.durationS, lines }] : [];
  });
}
