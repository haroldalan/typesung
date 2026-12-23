import { it } from 'vitest';
import fs from 'node:fs';
import { find } from '../../src/background/find';
it('coverage', async () => {
  const vs = JSON.parse(fs.readFileSync('shots/cov.json', 'utf8')); const rows: string[] = [];
  for (const v of vs) { const a: any = await find({ ...v, category: 'Music', live: false, captions: [{ id: 'a', lang: 'xx', auto: true }] }, null).catch((e) => ({ none: String(e) }));
    rows.push([v.title.slice(0, 46).padEnd(46), v.seconds, a.found ? `OK ${a.found.fit} ${a.found.credit?.name} lines=${a.found.lines.length} words=${a.found.lines.some((l: any) => l.words)} "${a.found.title.slice(0, 20)}" / ${a.found.artist.slice(0, 24)}` : a.needsCaptions ? 'needs captions' : a.none].join(' | ')); }
  fs.writeFileSync('shots/cov.txt', rows.join('\n'));
}, 400000);
