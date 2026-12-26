// node tools/lineups.mjs: writes src/background/lineups.json from what YouTube Music said (tools/score/lineup.json) and what was heard (tools/score/heard.json: how much later, s, and where that copy's first sung line stands; null where the line-up itself was heard to be wrong and what is found without it right).
import fs from 'node:fs';
const read = (f) => JSON.parse(fs.readFileSync(`tools/score/${f}.json`, 'utf8')), s = (ms) => Math.round(ms / 10) / 100, row = ([id, x]) => `${JSON.stringify(id)}:${JSON.stringify(x)}`;
const ear = read('heard'), lined = read('lineup');
// A line-up that runs past the video's end, and lyrics heard so much too late by it: that much was cut from the video's beginning since.
const long = Object.fromEntries(read('popular').map((v) => [v.id, v.seconds])), cut = (id, l) => l.seg.length === 1 && ear[id]?.[0] < 0 && (l.seg[0][0] + l.seg[0][2]) / 1000 > long[id] + 2;
for (const [id, l] of Object.entries(lined)) if (l.seg && cut(id, l)) { const by = -ear[id][0] * 1000, [v, song, n] = l.seg[0]; l.seg = [v >= by ? [v - by, song, n] : [0, song + by - v, n - by + v]]; delete ear[id]; }
const rows = Object.entries(lined).filter(([id, l]) => l.seg?.length && ear[id] !== null).map(([id, l]) => row([id, [l.song, l.len, ...l.seg.flat().map(s)]])), heard = Object.entries(ear).filter(([, h]) => h).map(row);
fs.writeFileSync('src/background/lineups.json', `{"lineups":{\n${rows.join(',\n')}\n},"heard":{\n${heard.join(',\n')}\n}}\n`);
console.log(rows.length, 'line-ups,', heard.length, 'heard,', fs.statSync('src/background/lineups.json').size, 'bytes');
