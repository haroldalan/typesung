export interface Target { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number }

export class GL {
  readonly gl: WebGL2RenderingContext;
  readonly half: boolean;
  private quad: WebGLVertexArrayObject;
  private programs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>();
  private many: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private cur!: { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> };

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('no WebGL2');
    this.gl = gl;
    this.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // The same square, drawn many times with six fours of numbers for each (WORD_VS).
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 96, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    gl.bindVertexArray(this.quad); this.many = { vao, buf };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  program(name: string, vs: string, fs: string) {
    const gl = this.gl;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'a'); for (let i = 0; i < 6; i++) gl.bindAttribLocation(p, i + 1, `i${i}`);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    this.programs.set(name, { p, u: new Map() });
  }
  use(name: string) { this.cur = this.programs.get(name)!; this.gl.useProgram(this.cur.p); return this; }
  private loc(n: string) {
    let l = this.cur.u.get(n);
    if (l === undefined) this.cur.u.set(n, (l = this.gl.getUniformLocation(this.cur.p, n)));
    return l;
  }
  f(n: string, ...v: number[]) {
    const l = this.loc(n); const gl = this.gl;
    if (v.length === 1) gl.uniform1f(l, v[0]); else if (v.length === 2) gl.uniform2f(l, v[0], v[1]); else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]); else gl.uniform4f(l, v[0], v[1], v[2], v[3]);
    return this;
  }
  t(n: string, unit: number, tex: WebGLTexture | null) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(this.loc(n), unit);
    return this;
  }
  to(t: Target | null, w?: number, h?: number) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t?.fb ?? null);
    gl.viewport(0, 0, t?.w ?? w!, t?.h ?? h!);
    return this;
  }
  /** One square for every 24 numbers. */
  drawMany(numbers: Float32Array, n: number) {
    const gl = this.gl;
    if (!n) return this;
    gl.bindVertexArray(this.many.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.many.buf); gl.bufferData(gl.ARRAY_BUFFER, numbers.subarray(0, n * 24), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(this.quad);
    return this;
  }
  draw() { this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); return this; }

  texture(filter: number = this.gl.LINEAR, wrap: number = this.gl.CLAMP_TO_EDGE) {
    const gl = this.gl; const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }
  target(w: number, h: number, kind: 'color' | 'mask' = 'color'): Target {
    const gl = this.gl; w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const tex = this.texture();
    if (kind === 'mask') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, null);
    else if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h };
  }
  free(t: Target | null | undefined) { if (t) { this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fb); } }
}
