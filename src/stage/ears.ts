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
      this.track = track;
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
    this.flux.push(rise); if (this.flux.length > 70) this.flux.shift();
    const mean = this.flux.reduce((a, b) => a + b, 0) / this.flux.length;
    if (rise > mean * 2.1 + 0.16 && now - this.hitAt > 0.2) { this.hitAt = now; this.pulse = Math.min(1, 0.45 + rise * 0.7); }
    this.slow += (all - this.slow) * Math.min(1, dt / 0.7);
    this.lo += (this.slow - this.lo) * Math.min(1, dt / (this.slow < this.lo ? 1.5 : 40));
    this.hi += (this.slow - this.hi) * Math.min(1, dt / (this.slow > this.hi ? 1.5 : 40));
    this.level = Math.min(1, Math.max(0, (this.slow - this.lo) / Math.max(0.05, this.hi - this.lo)));
  }
}
