// node tools/live/japanese.mjs [build] [videoId] [second] [out.png]: a shipping build (edge-mv3 has its dictionary unpacked) on a Japanese song.
// Says which dictionary files its worker read and with what answer, and pictures the words with their readings.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [build = 'edge-mv3', id = 'SX_ViT4Ra7k', at = '69', out = 'shots/japanese.png'] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '../..');
const src = fs.readFileSync(path.join(root, 'tools/live/driver.mjs'), 'utf8'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const executablePath = process.env.CHROME ?? /executablePath:\s*'([^']+)'/.exec(src)?.[1] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-ja-'));
const browser = await puppeteer.launch({ executablePath, headless: false, userDataDir: dir, enableExtensions: true, pipe: true, defaultViewport: null, args: ['--mute-audio', '--window-size=1400,900', '--no-first-run'] });
try {
  const ext = await browser.installExtension(path.join(root, '.output', build)), read = [];
  const worker = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes(ext), { timeout: 15000 });
  const net = await worker.createCDPSession(); await net.send('Network.enable');
  net.on('Network.responseReceived', (e) => { if (/\/dict\//.test(e.response.url)) read.push(`${path.basename(e.response.url)} ${e.response.status}`); });
  await (await worker.worker()).evaluate(() => chrome.storage.sync.set({ settings: { on: true, agreed: true } }));
  const page = await browser.newPage(); await page.goto(`https://www.youtube.com/watch?v=${id}&t=${at}s`, { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!document.querySelector('canvas.lv-stage'))); i++) await wait(400);
  await wait(6000); await page.screenshot({ path: out });
  console.log(build, 'dictionary:', read.length, read.join(', '), '| at', await page.evaluate(() => document.querySelector('video')?.currentTime));
} finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
