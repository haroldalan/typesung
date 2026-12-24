import { describe, expect, it } from 'vitest';
import { mayBeSong, readTitle } from '../src/shared/names';
const cases: [string, string, string, string][] = [
  ["NewJeans (뉴진스) 'Super Shy' Official MV", 'HYBE LABELS', 'Super Shy', 'NewJeans'],
  ["aespa 에스파 'Whiplash' MV", 'SMTOWN', 'Whiplash', 'aespa'],
  ["IU 'Love wins all' MV", '이지금 [IU Official]', 'Love wins all', 'IU'],
  ['The Weeknd - Blinding Lights (Official Video)', 'TheWeekndVEVO', 'Blinding Lights', 'The Weeknd'],
  ['YOASOBI「アイドル」 Official Music Video', 'YOASOBI', 'アイドル', 'YOASOBI'],
  ['@laufey - From The Start (Lyrics)', 'Dan Music', 'From The Start', 'laufey'],
  ['Daft Punk - Instant Crush (Official Video) ft. Julian Casablancas', 'DaftPunkVEVO', 'Instant Crush', 'Daft Punk'],
  ['Fujii Kaze - Shinunoga E-Wa (Not a MV)', 'Fujii Kaze', 'Shinunoga E-Wa', 'Fujii Kaze'],
  ['As It Was', 'Harry Styles - Topic', 'As It Was', 'Harry Styles'],
  ['Rema, Selena Gomez - Calm Down (Official Music Video)', 'HeisRemaVEVO', 'Calm Down', 'Rema, Selena Gomez'],
  ["Don't Start Now", 'Dua Lipa', "Don't Start Now", 'Dua Lipa'],
  ['Stray Kids "神메뉴(God\'s Menu)" M/V', 'JYP Entertainment', "神메뉴(God's Menu)", 'Stray Kids'],
  ['[MV] KISS OF LIFE _ Sticky', '1theK', 'Sticky', 'KISS OF LIFE'],
  ['【Ado】うっせぇわ (Usseewa)', 'Ado', 'うっせぇわ (Usseewa)', 'Ado'],
  ["LE SSERAFIM (르세라핌) 'ANTIFRAGILE' OFFICIAL M/V", 'HYBE LABELS', 'ANTIFRAGILE', 'LE SSERAFIM'],
];
describe('readTitle', () => {
  for (const [raw, author, title, artist] of cases) it(raw, () => { const n = readTitle(raw, author); expect(n.names[0]?.title).toBe(title); expect(n.names[0]?.artists).toContain(artist.split(',')[0]); });
  it('finds the singer among an Indian title\'s credits', () => {
    const n = readTitle('Kesariya - Brahmāstra | Ranbir Kapoor, Alia Bhatt | Pritam | Arijit Singh | Amitabh Bhattacharya| 4K', 'Sony Music India');
    expect(n.names.some((x) => x.title === 'Kesariya' && x.artists.includes('Arijit Singh'))).toBe(true);
  });
  it('finds a film\'s song', () => { const n = readTitle('JAWAN: Chaleya (Hindi) | Shah Rukh Khan | Nayanthara | Atlee | Anirudh | Arijit S, Shilpa R', 'T-Series'); expect(n.names.some((x) => x.title === 'Chaleya')).toBe(true); });
  it('tells songs from videos about songs', () => {
    expect(readTitle('Vocal coach reacts to Super Shy', 'Someone').not).toBe(true);
    expect(readTitle('How to fix a leaking tap - easy guide', 'Plumbing Joe').songlike).toBe(false);
    expect(readTitle('My day in Tokyo', 'Vlogger').songlike).toBe(false);
  });
  it('leaves no slash behind when what followed it was only the kind of upload', () => {
    const n = readTitle('[MV] 원슈타인 (Wonstein) - 존재만으로 (Your Existence) / Official Music Video', 'SEOUL MUSIC / 서울뮤직').names;
    expect(n.some((x) => x.title === '존재만으로' && x.artists[0] === '원슈타인')).toBe(true); expect(n.some((x) => x.title === 'Your Existence')).toBe(true); expect(n.every((x) => !/\/\s*$/.test(x.title + x.artists.join('')))).toBe(true);
  });
  it('reads "Song / Artist"', () => { expect(readTitle('夜に駆ける / YOASOBI', 'Ayase / YOASOBI').names[0]).toEqual({ title: '夜に駆ける', artists: ['YOASOBI', 'Ayase'] }); });
  it('leaves the slash in a name alone', () => { expect(readTitle('AC/DC - Thunderstruck (Official Video)', 'acdcVEVO').names[0]).toMatchObject({ title: 'Thunderstruck', artists: ['AC/DC', 'acdc'] }); });
  it('knows other performances', () => expect(readTitle('Adele - Hello (Live at the NRJ Awards)', 'AdeleVEVO').altered).toBe(true));
});

describe('songs filed under something other than Music', () => {
  const info = (title: string, category = 'Entertainment') => ({ id: 'x', title, author: 'Some TV', seconds: 250, category, live: false, artistChannel: false, captions: [] });
  const may = (title: string) => mayBeSong(info(title), readTitle(title, 'Some TV'));
  it('are known by "Video Song" and the like in their titles', () => {
    for (const t of ['Paper Moon Video Song | Some Film 2 | A Star | A Composer', 'Paper Moon Full Video Song | Some Film', 'Paper Moon - Lyrical Video | Some Film', 'Paper Moon Full Song (Audio) | Some Film', 'Paper Moon Lyrical Song | Some Film']) expect(may(t), t).toBe(true);
    expect(readTitle('Paper Moon Video Song | Some Film 2 | A Star', 'Some TV').names[0].title).toBe('Paper Moon');
  });
  it('and other videos still are not', () => { for (const t of ['Some Film 2 Trailer | A Star', 'Paper Moon Video Song Reaction | Some TV', 'Making of Paper Moon Video Song', 'A day at the film studio | Vlog', 'Lyrical miracles in cooking']) expect(may(t), t).toBe(false); });
});

it('knows a video with the words already in it by its title', () => {
  for (const t of ['PAPER MOON (with A Singer) | A Band | Some Line Of It Lyrical', 'Paper Moon - Lyrical Video | Some Film', 'Paper Moon Lyric Video', 'Paper Moon (Lyrics)', 'Lyrical: Paper Moon | Some Film']) expect(readTitle(t, 'Some TV').written, t).toBe(true);
  for (const t of ['Paper Moon Video Song | Some Film', 'Paper Moon (Official Video)']) expect(readTitle(t, 'Some TV').written, t).toBe(false);
});

describe('titles as the big film labels write them', () => {
  const first = (t: string, by = 'Some Label') => readTitle(t, by).names[0];
  it('lose the words that hang on the name', () => {
    for (const t of ['Paper Moon Song | A Singer | A Film', 'Paper Moon Lyrical Video | A Film | A Singer', 'PAPER MOON Title Song FULL VIDEO | A Star', 'Official Video: Paper Moon Song | A Singer', 'Lyrical: Paper Moon | A Film']) expect(first(t).title.toLowerCase(), t).toBe('paper moon');
    expect(readTitle('A Singer - Your Song (Official Video)', 'A Singer').names[0].title).toBe('Your Song');
  });
  it('may name the singer after a bracket', () => { for (const t of ['Paper Moon (Full Song) A Singer | Some Label', 'Paper Moon (Official Video) A Singer | Some Beats', 'Paper Moon ( Latest Punjabi Song 2024 ) A Singer']) expect(first(t), t).toMatchObject({ title: 'Paper Moon', artists: expect.arrayContaining(['A Singer']) }); });
  it('may give the name in two scripts', () => expect(readTitle('Mayavi \u0cae\u0cbe\u0caf\u0cbe\u0cb5\u0cbf | A Singer', 'Some Label').names.map((n) => n.title)).toEqual(expect.arrayContaining(['Mayavi', '\u0cae\u0cbe\u0caf\u0cbe\u0cb5\u0cbf'])));
  it('an album called a tour is no concert', () => { expect(readTitle('A Singer - Paper Moon | EL TOUR DEL MUNDO (Official Video)', 'A Singer').altered).toBe(false); expect(readTitle('A Singer - Paper Moon (World Tour)', 'A Singer').altered).toBe(true); });
});
