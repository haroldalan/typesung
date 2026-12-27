// The toolbar button's popup: what is happening on this tab, and the settings that hold everywhere.
// Timing and "not this song's lyrics" stay in the player, where the words can be seen while they change.
import { DEFAULTS, load, save, type Settings } from '../../src/content/settings';
import { clearCache, kept, resetAll, sized } from '../../src/shared/kept';
import { say, type FromPopup, type Status } from '../../src/shared/status';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const radios = (name: string) => [...document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)];
const app = chrome.runtime.getManifest();
let settings: Settings = DEFAULTS, status: Status | null = null, tab: number | undefined, send: FromPopup['type'] | null = null;

const ask = async (type: FromPopup['type']): Promise<Status | null> => (tab === undefined ? null : chrome.tabs.sendMessage(tab, { type }).catch(() => null));

function draw() {
  const said = say(status, settings), put = (id: string, t: string) => { if ($(id).textContent !== t) $(id).textContent = t; };
  put('head', said.head); put('more', said.more ?? ''); put('act', said.act?.say ?? ''); $('act').hidden = !said.act; send = said.act?.send ?? null;
  $<HTMLInputElement>('on').checked = settings.on; $<HTMLInputElement>('readings').checked = settings.readings; $<HTMLInputElement>('exact').checked = settings.exact; $<HTMLInputElement>('behind').checked = settings.behind;
  for (const r of radios('look')) r.checked = r.value === settings.look;
  for (const r of radios('main')) r.checked = r.value === settings.main;
  put('second', settings.main === 'original' ? 'Romanized beneath' : 'Original beneath');
  document.body.classList.toggle('off', !settings.on);
}
const set = (p: Partial<Settings>) => { settings = { ...settings, ...p }; void save(settings); draw(); };
async function look() { status = await ask('status'); draw(); }

document.querySelector('h1')!.textContent = document.title = app.short_name ?? app.name;
$('version').textContent = app.version;
$('on').onchange = () => set({ on: $<HTMLInputElement>('on').checked });
$('readings').onchange = () => set({ readings: $<HTMLInputElement>('readings').checked });
$('behind').onchange = () => set({ behind: $<HTMLInputElement>('behind').checked });
$('exact').onchange = () => set({ exact: $<HTMLInputElement>('exact').checked });
for (const r of radios('look')) r.onchange = () => set({ look: r.value as Settings['look'] });
for (const r of radios('main')) r.onchange = () => set({ main: r.value as Settings['main'] });
$('act').onclick = async () => { if (send) await ask(send); await look(); };

// Storage: how much is kept, and the two ways to clear it, each asked about first.
async function weigh() { const { said, cache } = await kept(); $('kept').textContent = `Settings ${sized(said)} · Cache ${sized(cache)}`; }
interface Clearing { from: string; text: string; yes: string; done: string; run: () => Promise<void> }
const CLEARINGS: Clearing[] = [
  { from: 'clear', text: 'Clear lyrics found and notes on videos? They are found again as songs play.', yes: 'Clear', done: 'Cache cleared', run: clearCache },
  { from: 'reset', text: 'Reset your settings, everything you set for single videos, and the cache? Typesung will ask before it looks up lyrics again.', yes: 'Reset', done: 'Everything reset', run: resetAll },
];
let asked: Clearing | null = null;
function sure(c: Clearing | null) {
  const from = asked?.from; asked = c; $('sure').hidden = !c;
  if (c) { $('sure-text').textContent = c.text; $('yes').textContent = c.yes; $('done').textContent = ''; $('no').focus(); } else if (from) $(from).focus();
}
for (const c of CLEARINGS) $(c.from).onclick = () => sure(c);
$('no').onclick = () => sure(null);
$('sure').onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); sure(null); } };
$('yes').onclick = async () => { const c = asked; if (!c) return; sure(null); await c.run(); $('done').textContent = c.done; await Promise.all([weigh(), look()]); };
// Changed in the player meanwhile.
chrome.storage.onChanged.addListener((c, area) => { if (area === 'sync' && c.settings) { settings = { ...DEFAULTS, ...(c.settings.newValue as object) }; draw(); } });

void (async () => {
  // `?tab=` is for the tests, which open this page in a tab of its own.
  const given = new URLSearchParams(location.search).get('tab');
  [settings, tab] = await Promise.all([load(), given ? Number(given) : chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => t?.id)]);
  // As it opens nothing slides: the switches are simply where they are.
  await Promise.all([look(), weigh()]); requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('opening'))); setInterval(() => void look(), 600);
})();
