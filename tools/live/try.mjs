// npm run try [address]: an ordinary Chrome window with the test build, for a person to use. Its own profile; nothing drives it.
// Opened plainly on purpose: Chrome with a debugging connection tells every page it is automated, and YouTube stops the video
// within a minute or so. So the extension is put in by hand, once; the profile keeps it, and each start takes up the newest build.
// What the extension does is written to .live/logs/, one line per event, read from Chrome's own log (test build only).
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const url = process.argv[2] ?? 'https://www.youtube.com';
const profile = path.join(root, '.live/try-profile'), build = path.join(root, '.output/chrome-mv3-devkit');
const logs = path.join(root, '.live/logs'); fs.mkdirSync(logs, { recursive: true });
const file = path.join(logs, `${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
const write = (o) => fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n');

// 4: put in by hand. One loaded for a single run by a tool leaves an entry too, and is gone the next time.
const installed = ['Preferences', 'Secure Preferences'].some((f) => { try { return Object.values(JSON.parse(fs.readFileSync(path.join(profile, 'Default', f), 'utf8')).extensions?.settings ?? {}).some((x) => x.path === build && x.location === 4); } catch { return false; } });
// Chrome goes on running the worker it kept from an earlier build: without its copy it takes the new one. Only this test profile's.
fs.rmSync(path.join(profile, 'Default/Service Worker'), { recursive: true, force: true });
const c = spawn(chrome, [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--enable-logging=stderr', url], { stdio: ['ignore', 'ignore', 'pipe'] });
createInterface({ input: c.stderr }).on('line', (l) => { const m = /"diary (\{.*\})", source: /.exec(l); if (m) fs.appendFileSync(file, m[1] + '\n'); else if (/CONSOLE/.test(l) && /lyric video|chrome-extension:/.test(l)) write({ what: 'console', text: l.slice(0, 600) }); });
c.on('exit', () => { write({ what: 'window closed' }); process.exit(0); });
write({ what: 'opened', url, installed });
if (!installed) { execFileSync('open', [path.dirname(build)]); console.log('First time only: in that window open chrome://extensions, turn on Developer mode, then drag the folder chrome-mv3-devkit from Finder onto that page.'); }
console.log(`Open. Diary: ${path.relative(root, file)}. Quit that Chrome window to end.`);
