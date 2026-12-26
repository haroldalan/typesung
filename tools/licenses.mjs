// node tools/licenses.mjs: writes public/THIRD_PARTY_NOTICES.txt, the licences of everything the package carries:
// the production dependencies in package-lock.json, the typefaces (copied from @fontsource by tools/fonts.mjs), and the model that finds people (tools/matte.mjs).
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const APACHE = fs.readFileSync(path.join(root, 'node_modules/@sglkc/kuromoji/LICENSE-2.0.txt'), 'utf8').trim();
const out = [], missing = [], kinds = {};
for (const [key, info] of Object.entries(lock.packages)) {
  if (!key || (info.dev && !/node_modules\/@fontsource/.test(key))) continue;
  const dir = path.join(root, key); if (!fs.existsSync(path.join(dir, 'package.json'))) continue;
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? 'UNKNOWN';
  const texts = fs.readdirSync(dir).filter((f) => /^(licen[sc]e|copying|notice)/i.test(f) && fs.statSync(path.join(dir, f)).isFile()).map((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim());
  // Google's model packages name the licence and leave its text out.
  if (!texts.length && license === 'Apache-2.0') texts.push(APACHE);
  if (!texts.length) missing.push(`${pkg.name} (${license})`);
  kinds[license] = (kinds[license] ?? 0) + 1;
  const repo = (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? pkg.homepage ?? '').replace(/^git\+/, '');
  out.push([`${pkg.name}@${pkg.version}`, `License: ${license}`, ...(repo ? [`Source: ${repo}`] : []), '', texts.join('\n\n') || '(the package ships no licence text; see its source)'].join('\n'));
}
out.push(['Robust Video Matting, MobileNetV3 (matte/rvm_mobilenetv3_512x288_fp16.tflite)', 'License: GPL-3.0', 'Source: https://github.com/PeterL1n/RobustVideoMatting', 'Changed: the weights are the authors\' own, in half precision; made into a LiteRT file for pictures of 512 by 288 by https://github.com/ldenoue/rvm-webgpu, whose scripts/convert_model.py makes it from them.', 'By Shanchuan Lin, Linjie Yang, Imran Saleemi and Soumyadip Sengupta.', '', fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').trim()].join('\n')); kinds['GPL-3.0'] = 1;
const rule = `\n\n${'='.repeat(78)}\n\n`;
fs.writeFileSync(path.join(root, 'public/THIRD_PARTY_NOTICES.txt'), `Third-party notices\n\nThis extension carries the open-source software and typefaces below, each under its own licence.\nWritten by tools/licenses.mjs.${rule}${out.sort().join(rule)}\n`);
console.log(`${out.length} notices`, JSON.stringify(kinds), missing.length ? `no text: ${missing.join(', ')}` : 'every one has its text');
