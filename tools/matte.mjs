// node tools/matte.mjs: writes public/matte's better finder of people: Google's LiteRT runtime out of node_modules, and checks the model beside it.
// The model is Robust Video Matting's MobileNetV3 (https://github.com/PeterL1n/RobustVideoMatting, GPL-3.0), its weights unchanged, made into a LiteRT file for
// pictures of 512 by 288 by https://github.com/ldenoue/rvm-webgpu (commit 57b8605, public/models; scripts/convert_model.py there makes it again from the original).
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'), to = path.join(root, 'public/matte'), from = path.join(root, 'node_modules/@litertjs/core/wasm');
for (const f of ['litert_wasm_jspi_internal.js', 'litert_wasm_jspi_internal.wasm']) { fs.copyFileSync(path.join(from, f), path.join(to, f)); fs.chmodSync(path.join(to, f), 0o644); }
const model = path.join(to, 'rvm_mobilenetv3_512x288_fp16.tflite'), is = createHash('sha256').update(fs.readFileSync(model)).digest('hex');
if (is !== 'cb2ca83943513d6a720dae5fdd2a7bcc759c70740c63c935d65fb0c061e591e9') throw new Error(`another model than the one tested: ${is}`);
console.log('public/matte is complete');
