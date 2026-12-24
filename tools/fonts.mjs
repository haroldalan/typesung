// Copies the typefaces the stage sets lyrics in to public/fonts and writes their index
// (src/stage/fonts.gen.ts). Big scripts come in slices by letter: only the slices a song needs are read.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public/fonts');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
// [name in the stage, package, css file, subsets (null: all), weight range, stretch range]
const FACES = [
  ['Grotesk', '@fontsource-variable/archivo', 'standard.css', /latin/, '100 900', '62% 125%'],
  ['Serif', '@fontsource-variable/playfair', 'opsz.css', /latin|cyrillic/, '300 900', null],
  ['SerifItalic', '@fontsource-variable/playfair', 'opsz-italic.css', /latin|cyrillic/, '300 900', null],
  ['Anton', '@fontsource/anton', '400.css', /latin/, '100 900', null],
  ['Instrument', '@fontsource/instrument-serif', '400.css', /latin/, '100 900', null],
  ['InstrumentItalic', '@fontsource/instrument-serif', '400-italic.css', /latin/, '100 900', null],
  ['BlackHan', '@fontsource/black-han-sans', '400.css', null, '100 900', null],
  ['Dela', '@fontsource/dela-gothic-one', '400.css', null, '100 900', null],
  ['SansKR', '@fontsource-variable/noto-sans-kr', 'index.css', null, '100 900', null],
  ['SansJP', '@fontsource-variable/noto-sans-jp', 'index.css', null, '100 900', null],
  ['SerifKR', '@fontsource-variable/noto-serif-kr', 'index.css', null, '200 900', null],
  ['SerifJP', '@fontsource-variable/noto-serif-jp', 'index.css', null, '200 900', null],
  ['AnekDeva', '@fontsource-variable/anek-devanagari', 'standard.css', /devanagari/, '100 800', '75% 125%'],
  ['AnekTamil', '@fontsource-variable/anek-tamil', 'standard.css', /tamil/, '100 800', '75% 125%'],
];
const index = {};
for (const [name, pkg, cssFile, only, weight, stretch] of FACES) {
  const dir = path.join(root, 'node_modules', pkg);
  const css = fs.readFileSync(path.join(dir, cssFile), 'utf8');
  const slices = [];
  for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const file = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(m[1])?.[1];
    const range = /unicode-range:\s*([^;]+)/.exec(m[1])?.[1];
    if (!file || (only && !only.test(file))) continue;
    fs.copyFileSync(path.join(dir, 'files', file), path.join(out, file));
    const ranges = (range ?? 'U+0-10FFFF').split(',').map((r) => { const [a, b] = r.trim().slice(2).split('-'); return [parseInt(a, 16), parseInt(b ?? a, 16)]; });
    slices.push([file, ranges.flat()]);
  }
  if (!slices.length) throw new Error(`no slices for ${name}`);
  index[name] = { weight, stretch, slices };
}
fs.writeFileSync(path.join(root, 'src/stage/fonts.gen.ts'), `// Written by tools/fonts.mjs.\nexport interface Face { weight: string; stretch: string | null; slices: [string, number[]][] }\nexport const FACES: Record<string, Face> = ${JSON.stringify(index)};\n`);
const size = fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0);
console.log(Object.entries(index).map(([k, v]) => `${k}:${v.slices.length}`).join(' '), (size / 1e6).toFixed(1) + ' MB');
