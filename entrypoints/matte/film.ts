/// <reference types="@webgpu/types" />
// The better finder of people: Robust Video Matting (Lin, Yang, Saleemi, Sengupta; GPL-3.0), which remembers the frames before,
// so that an outline does not jump about. It needs WebGPU, and a graphics card quick enough; without them the small one in main.ts does the work.
// The picture goes in and the outline comes out on the graphics card: nothing is read back.
import { getWebGpuDevice, isWebGPUSupported, loadAndCompile, loadLiteRt, supportsFeature, Tensor, type CompiledModel } from '@litertjs/core';

/** What it is shown: the whole picture, black beside it or above and below where its shape is another. */
export const FW = 512, FH = 288;
const file = (f: string) => chrome.runtime.getURL(`/matte/${f}` as any);

const IN = `@group(0) @binding(0) var pic: texture_2d<f32>; @group(0) @binding(1) var<storage, read_write> rgb: array<f32>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) at: vec3u) {
  if (at.x >= ${FW}u || at.y >= ${FH}u) { return; }
  let c = textureLoad(pic, at.xy, 0); let i = (at.y * ${FW}u + at.x) * 3u; rgb[i] = c.r; rgb[i + 1u] = c.g; rgb[i + 2u] = c.b; }`;
// The part that holds the picture, drawn over the whole outline. A number that is none (a card that miscounts) shows red.
const OUT = `@group(0) @binding(0) var<storage, read> pha: array<f32>; @group(0) @binding(1) var<uniform> box: vec4f;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0., 1.); }
fn at(x: i32, y: i32) -> f32 { return pha[u32(clamp(y, 0, ${FH - 1})) * ${FW}u + u32(clamp(x, 0, ${FW - 1}))]; }
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let q = (box.xy + p.xy / vec2f(${FW}., ${FH}.) * box.zw) * vec2f(${FW}., ${FH}.) - .5; let f = floor(q); let i = vec2i(f); let k = q - f;
  let a = mix(mix(at(i.x, i.y), at(i.x + 1, i.y), k.x), mix(at(i.x, i.y + 1), at(i.x + 1, i.y + 1), k.x), k.y);
  if ((bitcast<u32>(a) & 0x7f800000u) == 0x7f800000u) { return vec4f(1., 0., 0., 1.); }
  return vec4f(0., 0., 0., clamp(a, 0., 1.)); }`;

export interface Film {
  /** The outline of the whole picture, its alpha "person". `box`: where in `frame` the picture is, 0..1. `fresh`: another shot, and nothing of the last is remembered. */
  see(frame: ImageBitmap, box: readonly [number, number, number, number], fresh: boolean): Promise<ImageBitmap>;
  forget(): void;
  close(): void;
}

/** Null where it can't run. */
export async function film(): Promise<Film | null> {
  if (!isWebGPUSupported() || !(await supportsFeature('jspi'))) return null;
  const card = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  // No card at all, or one played by the processor.
  if (!card || card.info.isFallbackAdapter) return null;
  await loadLiteRt(file('litert_wasm_jspi_internal.js'), { jspi: true });
  const model: CompiledModel = await loadAndCompile(file('rvm_mobilenetv3_512x288_fp16.tflite'), { accelerator: 'webgpu', gpuOptions: { precision: 'fp16' } });
  const gpu = getWebGpuDevice();
  // Partly on the processor it would be slower than the small one.
  if (!model.isFullyAccelerated || !gpu) { model.delete(); return null; }

  // The card says what is wrong with a program later, and to nobody who doesn't ask; the outline would only stay empty.
  let wrong = false; gpu.addEventListener('uncapturederror', () => { wrong = true; }); void gpu.lost.then(() => { wrong = true; });
  gpu.pushErrorScope('validation');
  const pic = gpu.createTexture({ size: [FW, FH], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  const rgb = gpu.createBuffer({ size: FW * FH * 12, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  const where = gpu.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const into = gpu.createComputePipeline({ layout: 'auto', compute: { module: gpu.createShaderModule({ code: IN }), entryPoint: 'main' } });
  const put = gpu.createBindGroup({ layout: into.getBindGroupLayout(0), entries: [{ binding: 0, resource: pic.createView() }, { binding: 1, resource: { buffer: rgb } }] });
  const canvas = new OffscreenCanvas(FW, FH), show = canvas.getContext('webgpu')!, format = navigator.gpu.getPreferredCanvasFormat();
  show.configure({ device: gpu, format, alphaMode: 'premultiplied' });
  const out = gpu.createShaderModule({ code: OUT }), draw = gpu.createRenderPipeline({ layout: 'auto', vertex: { module: out, entryPoint: 'vs' }, fragment: { module: out, entryPoint: 'fs', targets: [{ format }] } });

  if (await gpu.popErrorScope()) { model.delete(); return null; }

  const kept = model.getInputDetails().filter((d) => d.name !== 'src');
  let memory: Record<string, Tensor> | null = null;
  const forget = () => { if (memory) for (const t of Object.values(memory)) t.delete(); memory = null; };
  const blank = () => Object.fromEntries(kept.map((d) => [d.name, new Tensor(new Float32Array([...d.shape].reduce((a, b) => a * b, 1)), [...d.shape])]));
  return {
    forget,
    close() { forget(); model.delete(); pic.destroy(); rgb.destroy(); where.destroy(); },
    async see(frame, box, fresh) {
      if (wrong) throw new Error('the graphics card failed');
      if (fresh) forget();
      const before = memory ?? blank(); memory = null;
      gpu.queue.copyExternalImageToTexture({ source: frame }, { texture: pic }, [FW, FH]);
      gpu.queue.writeBuffer(where, 0, new Float32Array(box));
      let e = gpu.createCommandEncoder(); const c = e.beginComputePass();
      c.setPipeline(into); c.setBindGroup(0, put); c.dispatchWorkgroups(FW / 8, FH / 8); c.end(); gpu.queue.submit([e.finish()]);
      const src = new Tensor(rgb, [1, FH, FW, 3], 'float32'), o = (await model.run({ src, ...before })) as Record<string, Tensor>;
      src.delete(); for (const t of Object.values(before)) t.delete();
      memory = { r1i: o.r1o, r2i: o.r2o, r3i: o.r3o, r4i: o.r4o };
      e = gpu.createCommandEncoder(); const r = e.beginRenderPass({ colorAttachments: [{ view: show.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] });
      r.setPipeline(draw); r.setBindGroup(0, gpu.createBindGroup({ layout: draw.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: o.pha.toGpuBuffer() } }, { binding: 1, resource: { buffer: where } }] })); r.draw(3); r.end();
      gpu.queue.submit([e.finish()]);
      const mask = canvas.transferToImageBitmap();
      // No further frame is begun before this one is done: none piles up on a slow card.
      await gpu.queue.onSubmittedWorkDone();
      o.pha.delete(); o.fgr?.delete();
      return mask;
    },
  };
}
