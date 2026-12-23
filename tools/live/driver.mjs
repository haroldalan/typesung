// Live-test browser: Google Chrome with its own profile (.live/chrome-profile, signed out),
// the built extension loaded, and a small command server on 127.0.0.1:9555.
//   node tools/live/driver.mjs [extensionDir]
//   node tools/live/run.mjs file.mjs | -e 'return await page.title()'
// A command is the body of an async function with { browser, page, ext, sleep, shot } in scope.
// Tabs are muted through Chrome's tab mute, which leaves the page's own audio readable.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const root = path.resolve(import.meta.dirname, '../..');
const extDir = path.resolve(root, process.argv[2] || '.output/chrome-mv3');
const PORT = Number(process.env.LV_PORT) || 9555;
fs.mkdirSync(path.join(root, 'shots'), { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  userDataDir: path.join(root, '.live/chrome-profile'),
  headless: false, pipe: true, enableExtensions: true, defaultViewport: null,
  ignoreDefaultArgs: ['--enable-automation'],
  args: ['--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900',
    ...(process.env.LV_SOUND ? [] : ['--mute-audio'])],
});
const state = { ext: null, page: (await browser.pages())[0] ?? (await browser.newPage()) };
const logs = [];
const watch = (p) => {
  p.on('response', (r) => { if (r.status() >= 400 && /googlevideo|youtubei|timedtext/.test(r.url())) logs.push(`[http] ${r.status()} ${new URL(r.url()).host.slice(0, 30)}${new URL(r.url()).pathname.slice(0, 40)}`); });
  p.on('console', (m) => { logs.push(`[${m.type()}] ${m.text()}`.slice(0, 600)); if (logs.length > 800) logs.shift(); });
  p.on('pageerror', (e) => logs.push(`[pageerror] ${e?.stack ?? e}`.slice(0, 900)));
};
watch(state.page);
async function install() {
  if (state.ext) await browser.uninstallExtension(state.ext).catch(() => {});
  if (process.env.LV_NO_EXT) return null;
  state.ext = fs.existsSync(path.join(extDir, 'manifest.json')) ? await browser.installExtension(extDir) : null;
  return state.ext;
}
await install();
await install();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name, opts = {}) => { const f = path.join(root, 'shots', name); await state.page.screenshot({ path: f, ...opts }); return f; };
const AsyncFunction = (async () => {}).constructor;

http.createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  try {
    const fn = new AsyncFunction('browser', 'page', 'ext', 'sleep', 'shot', 'install', 'logs', 'state', 'root', body);
    const out = await fn(browser, state.page, state.ext, sleep, shot, install, logs, state, root);
    res.end(JSON.stringify({ ok: true, out }));
  } catch (e) { res.end(JSON.stringify({ ok: false, error: String(e?.stack ?? e) })); }
}).listen(PORT, '127.0.0.1', () => console.log(`ready on ${PORT}, extension ${state.ext}`));
browser.on('disconnected', () => process.exit(0));
