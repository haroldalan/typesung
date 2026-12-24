// The song's name and who sings it, out of a YouTube title.

import type { VideoInfo } from './video';

export interface Name { title: string; artists: string[] }
export interface Named {
  /** Ways to read the title, likeliest first. */
  names: Name[];
  /** The words are already in the picture. */
  written: boolean;
  /** A sound recording with a static card. */
  audio: boolean;
  /** Another performance or treatment: the album's timing can't fit. */
  altered: boolean;
  /** What kind of other version, by the title: each finds it in a copy's title too. */
  kinds: RegExp[];
  /** About a song, not a song. */
  not: boolean;
  /** The title is shaped like a song's. */
  songlike: boolean;
  /** A lyric video: the recording itself, under words. */
  lyric: boolean;
}

const NOT = /\b(reacts?|reaction|tutorial|lesson|how to (?:play|sing)|cover by|karaoke tutorial|interview|behind the (?:scenes|song)|making of|making film|teaser|trailer|preview|review|explained|analysis|ranking|ranked|tier list|playlist|full album|megamix|mashup|compilation|podcast|vlog|episode|unboxing|instrumental|type beat|1 hour|10 hours?)\b|\ub9ac\uc561\uc158|\ud2f0\uc800|\uba54\uc774\ud0b9/i;
const WRITTEN = /\b(?:lyrics?|lyrical|lyric video|karaoke|colou?r coded|han\/?rom\/?eng|with lyrics)\b|\uac00\uc0ac|\u6b4c\u8a5e|\u6b4c\u8bcd/i;
const AUDIO = /\b(?:official audio|audio|visuali[sz]er|static)\b/i;
const ALTERED = /\b(?:live|concert|acoustic|remix|sped[- ]?up|slowed|reverb|nightcore|8d|cover|unplugged|session|(?:world|eras|concert|live) tour|tour \d{4}|stage|inkigayo|music bank|m ?countdown|show!? ?music ?core|fancam|a ?cappella|piano version|demo)\b|\u76f4\u64ae|\ucee4\ubc84|\uc9c1\ucea0|\ub77c\uc774\ube0c/i;
const SONG = /\b(?:(?:full |official )?(?:video|audio|lyrical|title|film|movie) songs?|full song|song video|lyrical video|official (?:music )?(?:video|audio|mv|m\/v|lyric video|visuali[sz]er)|music video|m\/?v|mv|lyrics?|audio|visuali[sz]er|feat\.?|ft\.?|prod\.?)\b|\uac00\uc0ac|\u6b4c\u8a5e/i;

/** Words that only say what kind of upload it is. */
const JUNK = /\b(?:official|music|lyrics?|video|audio|visuali[sz]er|mv|m\/v|m v|hd|hq|4k|8k|uhd|1080p|60 ?fps|full song|full video|video song|lyrical|letra|performance (?:video|ver(?:sion)?\.?)|dance practice|explicit|clean|clip officiel|clip|videoclip oficial|video oficial|videoclip|remastered(?: \d{4})?|color coded|han\/?rom\/?eng|with|not a|\d{4} remaster)\b|\uac00\uc0ac|\u6b4c\u8a5e|\u6b4c\u8bcd|\ubba4\uc9c1\ube44\ub514\uc624/gi;

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s\-\u2013\u2014|:~,.&/]+|[\s\-\u2013\u2014|:~,&/]+$/g, '').trim();
/** Brackets that hold nothing but junk go; one that names a singer or a version stays. */
function stripped(s: string): string {
  let t = s.replace(/[([\u3010\uff08\uff3b]([^)\]\u3011\uff09\uff3d]*)[)\]\u3011\uff09\uff3d]/g, (all, inner: string) => {
    const left = tidy(inner.replace(JUNK, ' ').replace(/[^\p{L}\p{N}]+/gu, ' '));
    return left && !/^(?:ver|version|the)$/i.test(left) ? all : ' ';
  });
  t = t.replace(/#\S+/g, ' ').replace(/\b(?:official\s+(?:music\s+video|video|mv|m\/v|audio|lyric(?:s)?\s+video|visuali[sz]er)|music\s+video|lyric(?:s)?\s+video|m\/v|mv|full\s+video\s+song|full\s+song|video\s+song|4k|8k|hd|lyrics|lyrical|letra)\b\.?/gi, ' ').replace(/\uac00\uc0ac|\u6b4c\u8a5e|\ubba4\uc9c1\ube44\ub514\uc624/g, ' ');
  return tidy(t.replace(/([(\[])\s*[-|:,]*\s*/g, '$1').replace(/\s*[-|:,]*\s*([)\]])/g, '$1'));
}
const channel = (a: string) => tidy(a.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\b(?:official|channel|music|records?|labels?|entertainment)\b/gi, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'));
/** "NewJeans (뉴진스)": both names; "A & B, C": each. */
function people(s: string): string[] {
  const out: string[] = [];
  const bare = s.replace(/[([\uff08]([^)\]\uff09]*)[)\]\uff09]/g, (_, i: string) => { out.push(i); return ' '; });
  const parts = [bare, ...out].flatMap((p) => p.split(/\s*(?:,|&|\+|\bx\b|\bfeat\.?|\bft\.?|\band\b|\u00d7)\s*/i)).map(tidy).filter((p) => p && !/^\d+$/.test(p));
  // "aespa 에스파": the same name twice, in two scripts.
  const split = parts.flatMap((p) => (/[a-z]/i.test(p) && /[\u3040-\u9fff\uac00-\ud7af]/.test(p) ? [tidy(p.replace(/[\u3040-\u9fff\uac00-\ud7af]+/g, ' ')), tidy(p.replace(/[^\u3040-\u9fff\uac00-\ud7af]+/g, ' '))] : []));
  return [...new Set([...(split.length ? split : [tidy(bare)]), ...parts])].filter(Boolean);
}
const dropFeat = (s: string) => tidy(s.replace(/\s*[([]?\s*\b(?:feat|ft|prod)\b\.?[^)\]]*[)\]]?/gi, ' '));

/** What stands in quotes, by the kind of quote: an apostrophe inside "God's Menu" closes nothing. */
const QUOTES = [/\u300c([^\u300d]{1,80})\u300d/, /\u300e([^\u300f]{1,80})\u300f/, /["\u201c]([^"\u201d]{1,80})["\u201d]/, /(?:^|[\s)\]])['\u2018]([^\u2019']{1,80}(?:['\u2019]\p{L}[^\u2019']*)*)['\u2019](?=$|[\s,.!?([])/u];
function quoted(s: string): { inner: string; at: number } | null {
  for (const q of QUOTES) { const m = q.exec(s); if (m && tidy(m[1])) return { inner: tidy(m[1]), at: m.index }; }
  return null;
}

/** "\ubd04\ub0a0 (Spring Day)": a song with a name in each script goes by either. */
function twice(names: Name[]): Name[] {
  return names.flatMap((n) => { const m = /^(.+?)\s*[(\uff08]([^)\uff09]+)[)\uff09]$/.exec(n.title); return m ? [n, { title: tidy(m[1]), artists: n.artists }, { title: tidy(m[2]), artists: n.artists }] : [n, ...sides(n.title).map((title) => ({ title, artists: n.artists }))]; });
}

/** What the big film labels put before a song's name ("Full Video: ..."), and after it ("... Full Video Song"). */
const BEFORE = /^(?:(?:official|full|lyrical|lyrics?|new|latest)\s+)*(?:video|audio|song|lyrical|lyrics?|jukebox)(?:\s+(?:song|video))?\s*:\s*/i;
const AFTER = /(?:\s+(?:official|full|title|video|audio|song|lyrical|lyrics?|hd|4k))+$/i;
/** "Sakhiyaan (Full Song) Maninder Buttar": what stands before a bracket of junk is the song, and after it who sings. */
function parted(s: string): { title: string; by: string } | null {
  const m = /^([^([\-\u2013\u2014]{2,60}?)\s*[([]([^)\]]+)[)\]]\s*(.+)$/.exec(s);
  if (!m || !tidy(m[2].replace(/#/g, '')) || tidy(m[2].replace(JUNK, ' ').replace(/\b(?:latest|new|songs?|full|hindi|punjabi|tamil|telugu|malayalam|kannada|bengali|bangla|bhojpuri|haryanvi|marathi|gujarati|\d{4})\b/gi, ' ').replace(/[^\p{L}\p{N}]+/gu, ' '))) return null;
  const title = stripped(m[1].replace(BEFORE, '')), by = dropFeat(stripped(m[3]));
  return title && by && !/^[([]/.test(by) ? { title, by } : null;
}

/** "Mayavi \u0cae\u0cbe\u0caf\u0cbe\u0cb5\u0cbf": the same name in two scripts, side by side. */
function sides(t: string): string[] {
  const m = /^([\p{Script=Latin}\p{M}\d\s'.,!-]+?)\s+((?:(?!\p{Script=Latin})[\p{L}\p{M}\s])+)$/u.exec(t) ?? /^((?:(?!\p{Script=Latin})[\p{L}\p{M}\s])+?)\s+([\p{Script=Latin}\p{M}\d\s'.,!-]+)$/u.exec(t);
  return m && /\p{L}/u.test(m[1]) && /\p{L}/u.test(m[2]) ? [tidy(m[1]), tidy(m[2])].filter(Boolean) : [];
}

const KINDS: RegExp[] = [/\b(?:re?mix|rmx)\b/i, /\b(?:acoustic|unplugged|ac[u\u00fa]stic[oa]|acoustique)\b/i, /\b(?:live|ao vivo|en vivo|en directo|concert|tour)\b/i, /\b(?:slowed|reverb)\b/i, /\bsped[- ]?up\b/i, /\bdemo\b/i, /\bcover\b/i, /\bpiano\b/i];
export function readTitle(raw: string, author: string): Named {
  const flags = { written: WRITTEN.test(raw), audio: AUDIO.test(raw) || / - Topic$/i.test(author), altered: ALTERED.test(raw), kinds: KINDS.filter((k) => k.test(raw)), not: NOT.test(raw), lyric: /\blyric(?:s|al)?\b/i.test(raw), songlike: SONG.test(raw) || / - Topic$/i.test(author) || /VEVO$/i.test(author) };
  const names: Name[] = [];
  const add = (title: string, artists: string[]) => {
    const t = dropFeat(title); if (!t) return;
    const a = [...new Set(artists.map(tidy).filter(Boolean))].slice(0, 8);
    if (!names.some((n) => n.title === t && n.artists[0] === a[0])) names.push({ title: t, artists: a });
  };
  if (/ - Topic$/i.test(author)) { add(raw, [channel(author)]); return { names, ...flags }; }
  // "Ayase / YOASOBI": a channel of both.
  const by = author.split(/\s+\/\s+/).map(channel).filter(Boolean);
  const text = raw.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, (c) => (c === '\u200d' || c === '\u200c' ? c : '')).replace(/@(\w)/g, '$1');
  // "Song / Artist", "... / Official Music Video": a slash with room around it parts them; the one in AC/DC does not.
  const pieces = text.replace(/[([][^)\]]*[)\]]/g, (b) => b.replace(/[|\/]/g, ' ')).split(/\s*[|\uff5c]\s*|\s+\/\s+/), segments = pieces.map((p) => stripped(p.replace(BEFORE, ''))).filter(Boolean);
  const head = segments[0] ?? stripped(text);
  const others = segments.slice(1).flatMap(people);
  const singers = /\b(?:feat|ft)\b\.?\s*([^)\]|]+)/i.exec(text)?.[1];
  const guests = singers ? people(singers) : [];
  for (const p of pieces.slice(0, 2)) { const x = parted(p); if (x) { add(x.title, [...people(x.by), ...guests, ...others, ...by]); break; } }
  // ARTIST 'Title', ARTIST\u300cTitle\u300d
  const quote = quoted(head);
  if (quote) add(quote.inner, [...people(dropFeat(head.slice(0, quote.at)).replace(/\s*-\s*$/, '')), ...by, ...guests, ...others]);
  // \u3010ARTIST\u3011Title
  const tag = /^\u3010([^\u3011]+)\u3011\s*(.+)$/.exec(head);
  if (tag) add(tag[2], [...people(tag[1]), ...by]);
  const dash = /^(.+?)\s+[-\u2013\u2014~:_]\s+(.+)$/.exec(head) ?? /^(.+?)\s*[\u2013\u2014]\s*(.+)$/.exec(head);
  if (dash) {
    const left = dash[1], right = dash[2];
    add(right, [...people(dropFeat(left)), ...by, ...guests]);
    add(left, [...people(dropFeat(right)), ...others, ...by, ...guests]);
  }
  // Film: Song
  const film = /^([^:]{2,40}):\s+(.+)$/.exec(head);
  if (film) add(film[2].replace(/\s*\((?:hindi|tamil|telugu|kannada|malayalam)\)/i, ''), [...others.slice(0, 1), film[1], ...others.slice(1), ...by]);
  if (!dash && !quote && !tag && !film || others.length) add(dash ? dash[1] : head, [...others, ...by, ...guests]);
  if (/ - |[|\u300c]/.test(raw) || quote) flags.songlike ||= !!quote && /mv|m\/v/i.test(raw);
  // The bare name first where a label's words hang on it; as written too, for a song that is called "Your Song".
  const bare = names.flatMap((n) => { const t = tidy(n.title.replace(AFTER, '')); return t && t !== n.title ? (segments.length > 1 ? [{ ...n, title: t }, n] : [n, { ...n, title: t }]) : [n]; });
  return { names: twice(bare).filter((n, i, all) => all.findIndex((o) => o.title === n.title && o.artists[0] === n.artists[0]) === i).slice(0, 6), ...flags };
}

/** A name as the song's label gave it: "Hello (Official Music Video)" by "Lady Gaga & Bruno Mars". */
export function official(title: string, by: string): Name {
  const each = by.split(/\s*(?:,|&)\s*/).map(tidy).filter(Boolean);
  return { title: dropFeat(stripped(title)) || title, artists: [...new Set([...each, tidy(by)])].slice(0, 8) };
}

/** Worth asking the lyrics sites about? Other videos' titles are never sent anywhere. */
export function mayBeSong(info: VideoInfo, named: Named): boolean {
  if (info.live || named.not || info.seconds < 50 || info.seconds > 900) return false;
  return info.category === 'Music' || info.artistChannel || named.songlike;
}
