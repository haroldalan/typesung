/** Steps a second the beat is weighed in, and how many seconds of them. */
const STEPS = 50, LONG = 9;
/** The evenness of the drums, low and high together, from which on people dance to it. Measured on 28 s each of two dozen known songs: 8 of 11 dance songs are over it, and one slow song of 13, whose hi-hat never rests; that one is told by its slow words (session.ts). */
const DANCES = 0.58;
/** That many weighings, a second apart, before anything is said, and the last so many count: one roll of the drums is no dance. */
const FEW = 5, MANY = 16;
/** How evenly hits come, 0..1: their best likeness to themselves a beat later. `x`: how loud that end of the sound is, step by step. */
export function drive(x: ArrayLike<number>): number {
  const n = x.length - 2; if (n < STEPS * 4) return 0;
  const y = new Float32Array(n); let mean = 0, all = 0;
  for (let i = 0; i < n; i++) mean += y[i] = Math.max(0, x[i + 2] - x[i]);
  mean /= n; for (let i = 0; i < n; i++) { y[i] -= mean; all += y[i] * y[i]; }
  // Somebody hums, or nothing is heard at all.
  if (all / n < 1e-5) return 0;
  let best = 0;
  for (let lag = 15; lag < 50; lag++) { let s = 0; for (let i = lag; i < n; i++) s += y[i] * y[i - lag]; best = Math.max(best, s / all); }
  return best;
}

/** Listens to the song playing: its beat (0..1, falling off after each hit) and how loud this part is for this song. */
export class Ears {
  pulse = 0;
  level = 0.5;
  private an: AnalyserNode | null = null;
  private ac: AudioContext | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private bins = new Uint8Array(0);
  private last = new Float32Array(0);
  private flux: number[] = [];
  private lo = 0.05;
  private hi = 0.2;
  private slow = 0;
  private hitAt = 0;
  private track: MediaStreamTrack | null = null;
  private top: number[] = []; private low: number[] = []; private from = -10; private weighed = 0; private beats: number[] = [];
  /** How much of a beat to move to the song has, as heard lately: 0 to 2. */
  get beat() { const b = [...this.beats].sort((x, y) => x - y); return b.length < FEW ? 0 : b[b.length >> 1]; }
  get dances() { return this.beat >= DANCES; }

  constructor(private video: HTMLVideoElement) {}

  /** The stream changes with every video and ad; asked again when the last one ended. */
  attach() {
    if (this.track?.readyState === 'live') return;
    this.detach();
    try {
      const stream = (this.video as any).captureStream?.() as MediaStream | undefined;
      const track = stream?.getAudioTracks()[0];
      stream?.getVideoTracks().forEach((t) => t.stop());
      if (!track) return;
      this.track = track; this.beats = []; this.from = -10;
      this.ac ??= new AudioContext({ latencyHint: 'interactive' });
      void this.ac.resume();
      this.src = this.ac.createMediaStreamSource(new MediaStream([track]));
      this.an = this.ac.createAnalyser();
      this.an.fftSize = 1024;
      this.an.smoothingTimeConstant = 0;
      this.src.connect(this.an);
      this.bins = new Uint8Array(this.an.frequencyBinCount);
      this.last = new Float32Array(12);
    } catch { /* no audio to hear: the stage runs without a beat */ }
  }
  private weigh(now: number) {
    // The first look, or one after a wait: what was heard before does not join on.
    if (now - this.from - this.top.length / STEPS > 0.5) { this.from = now; this.top = []; this.low = []; }
    let high = 0, low = 0; for (let i = 100; i < 300; i++) high += this.bins[i] / 51000; for (let i = 1; i < 6; i++) low += this.bins[i] / 1275;
    while (this.from + this.top.length / STEPS <= now) { this.top.push(high); this.low.push(low); }
    while (this.top.length > STEPS * LONG) { this.top.shift(); this.low.shift(); this.from += 1 / STEPS; }
    if (this.top.length < STEPS * LONG || now - this.weighed < 1) return;
    this.weighed = now; this.beats.push(drive(this.top) + drive(this.low)); if (this.beats.length > MANY) this.beats.shift();
  }
  detach() { this.src?.disconnect(); this.an?.disconnect(); this.track?.stop(); this.src = null; this.an = null; this.track = null; }
  close() { this.detach(); void this.ac?.close().catch(() => {}); this.ac = null; }

  tick(now: number, dt: number) {
    this.pulse *= Math.exp(-dt / 0.16);
    if (!this.an) return;
    this.an.getByteFrequencyData(this.bins);
    let rise = 0; let all = 0;
    for (let i = 1; i < 6; i++) { const v = this.bins[i] / 255; rise += Math.max(0, v - this.last[i]); this.last[i] = v; }
    for (let i = 2; i < 200; i++) all += this.bins[i] / 255;
    all /= 198;
    this.weigh(now);
    this.flux.push(rise); if (this.flux.length > 70) this.flux.shift();
    const mean = this.flux.reduce((a, b) => a + b, 0) / this.flux.length;
    if (rise > mean * 2.1 + 0.16 && now - this.hitAt > 0.2) { this.hitAt = now; this.pulse = Math.min(1, 0.45 + rise * 0.7); }
    this.slow += (all - this.slow) * Math.min(1, dt / 0.7);
    this.lo += (this.slow - this.lo) * Math.min(1, dt / (this.slow < this.lo ? 1.5 : 40));
    this.hi += (this.slow - this.hi) * Math.min(1, dt / (this.slow > this.hi ? 1.5 : 40));
    this.level = Math.min(1, Math.max(0, (this.slow - this.lo) / Math.max(0.05, this.hi - this.lo)));
  }
}
