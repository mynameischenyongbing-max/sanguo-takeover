import type { SfxEvent } from './Game';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private lastPlayed = new Map<SfxEvent, number>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(sfx: SfxEvent): void {
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(sfx) ?? 0;
    const throttle = sfx === 'melee' || sfx === 'bow' ? 65 : 40;
    if (nowMs - prev < throttle) return;
    this.lastPlayed.set(sfx, nowMs);

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    switch (sfx) {
      case 'click':
        this.tone(ctx, 'triangle', 680, 440, 0.045, 0.08, now);
        break;
      case 'spawn':
        // 战鼓轻敲 + 吹号起音
        this.tone(ctx, 'sine', 160, 88, 0.09, 0.12, now);
        this.tone(ctx, 'triangle', 360, 580, 0.08, 0.09, now + 0.02);
        break;
      case 'melee':
        // 低频肉搏闷响 + 高频兵刃清脆金铁交击泛音
        this.tone(ctx, 'triangle', 175, 62, 0.075, 0.11, now);
        this.tone(ctx, 'square', 1380 + Math.random() * 280, 620, 0.038, 0.04, now);
        break;
      case 'bow':
        this.tone(ctx, 'sawtooth', 980, 310, 0.055, 0.055, now);
        break;
      case 'explosion':
        // 攻城重击/雷鸣/火攻层次感冲击
        this.tone(ctx, 'sawtooth', 145, 34, 0.3, 0.18, now);
        this.tone(ctx, 'square', 240, 52, 0.2, 0.09, now + 0.015);
        this.noiseBurst(ctx, 0.22, 0.11, now);
        break;
      case 'event':
        this.tone(ctx, 'sine', 523.25, 659.25, 0.12, 0.11, now);
        this.tone(ctx, 'sine', 659.25, 783.99, 0.18, 0.11, now + 0.11);
        break;
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.tone(ctx, 'triangle', n, n, 0.24, 0.13, now + idx * 0.11);
        });
        break;
      }
      default:
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startTime + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    duration: number,
    volume: number,
    startTime: number,
  ): void {
    const frameCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frameCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
  }
}
