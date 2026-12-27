/** Zikir bitişi: pes tarafta, birbirini tamamlayan ve aşağı inerek dinlenen iki tel (re, la). */
const FINISH_NOTES = [
  { at: 0, hz: 293.66, level: 0.16 },
  { at: 0.26, hz: 220, level: 0.2 }
];

/** [temel sese oranı, payı, sönme süresi (sn)] */
const STRING_PARTIALS = [
  [1, 1, 1.9],
  [2, 0.42, 1.2],
  [3, 0.16, 0.7],
  [4, 0.05, 0.4]
] as const;

export class AudioService {
  private static ctx: AudioContext | null = null;
  private static compressor: DynamicsCompressorNode | null = null;

  private static init(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      try {
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-24, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(30, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(12, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.25, this.ctx.currentTime);
        this.compressor.connect(this.ctx.destination);
      } catch {
        this.compressor = null;
      }
    }
  }

  static play(type: 'tick' | 'finish'): void {
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const now = this.ctx.currentTime;
      const out = this.compressor ?? this.ctx.destination;
      if (type === 'tick') this.tick(this.ctx, out, now);
      else for (const note of FINISH_NOTES) this.string(this.ctx, out, now + note.at, note.hz, note.level);
    } catch {
      // Safe no-op on restricted audio contexts
    }
  }

  private static tick(ctx: AudioContext, out: AudioNode, now: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(out);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Yumuşak çekilmiş tel: perdesi kaymaz, tiz sesleri pes seslerinden önce söner. */
  private static string(ctx: AudioContext, out: AudioNode, at: number, hz: number, level: number): void {
    for (const [ratio, share, seconds] of STRING_PARTIALS) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(out);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz * ratio, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(level * share, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      osc.start(at);
      osc.stop(at + seconds + 0.02);
    }
  }
}

export function triggerVibrate(pattern: number | number[], enabled: boolean): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Safe no-op
    }
  }
}
