// Copies the face finder to public/faces. As published, three of its helpers build functions out of strings,
// which an extension's pages rightly forbid. The people finder (public/matte) comes from the same toolchain
// with those three written as plain functions: they are put in their place here.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const from = path.join(root, 'node_modules/@mediapipe/face_detection'), out = path.join(root, 'public/faces');
const GLUE = 'face_detection_solution_simd_wasm_bin.js';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
// It reads its small model before it can be told to use the large one, so both are here.
for (const f of ['face_detection.js', 'face_detection_short.binarypb', 'face_detection_short_range.tflite', 'face_detection_full.binarypb', 'face_detection_full_range_sparse.tflite', GLUE, GLUE.replace('.js', '.wasm'), GLUE.replace('.js', '.data')]) {
  fs.writeFileSync(path.join(out, f), fs.readFileSync(path.join(from, f)));
}
fs.copyFileSync(path.join(root, 'public/matte/pre.js'), path.join(out, 'pre.js'));

/** A function's whole text, found by its name. */
function take(src, name) {
  const at = src.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`${name} is not there`);
  for (let i = src.indexOf('{', at), depth = 0, quote = null; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error(`${name} has no end`);
}
let glue = fs.readFileSync(path.join(out, GLUE), 'utf8');
const plain = fs.readFileSync(path.join(root, 'public/matte/selfie_segmentation_solution_simd_wasm_bin.js'), 'utf8');
for (const name of ['createNamedFunction', 'craftInvokerFunction', '__emval_get_method_caller']) {
  const put = take(plain, name).replace(/\bemval_(lookupTypes|addMethodCaller)\b/g, '__emval_$1');
  glue = glue.replace(take(glue, name), () => put);
}
if (/new Function\(|new_\(Function/.test(glue)) throw new Error('something is still built out of strings');
fs.writeFileSync(path.join(out, GLUE), glue);
console.log('public/faces written');
