import type { GameEvent } from '../engine/types';

export type Cue =
  | 'hit-light' | 'hit-medium' | 'hit-heavy' | 'block' | 'swing-light' | 'swing-medium' | 'swing-heavy'
  | 'jump' | 'land' | 'knockdown' | 'grab' | 'ko' | 'super' | 'clash' | 'fight' | 'dizzy';

/** The sounds one tick's events make. A swing that connects the same tick plays its hit, not a whoosh. */
export function cuesFor(events: readonly GameEvent[]): Cue[] {
  const connected = new Set<number>();
  for (const e of events) if (e.type === 'hit' || e.type === 'block') connected.add(e.attacker);
  const cues: Cue[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'hit': cues.push(`hit-${e.strength}`); break;
      case 'block': case 'throwEscape': cues.push('block'); break;
      case 'swing': if (!connected.has(e.player)) cues.push(`swing-${e.strength}`); break;
      case 'jump': cues.push('jump'); break;
      case 'land': cues.push('land'); break;
      case 'knockdown': cues.push('knockdown'); break;
      case 'throw': cues.push('grab'); break;
      case 'ko': cues.push('ko'); break;
      case 'superFlash': cues.push('super'); break;
      case 'clash': cues.push('clash'); break;
      case 'fight': cues.push('fight'); break;
      case 'dizzy': cues.push('dizzy'); break;
      default: break;
    }
  }
  return [...new Set(cues)];
}

const MUTE_KEY = 'evs-sound-off';

/**
 * Sound effects synthesized with Web Audio (no sound files), played from engine events.
 * Browsers only allow sound once the player has pressed a key or clicked: call unlock() from those.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted: boolean;

  constructor(private readonly win: Window) {
    let saved = false;
    try { saved = win.localStorage?.getItem(MUTE_KEY) === '1'; } catch { /* storage may be blocked */ }
    this.muted = saved;
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const AC = (this.win as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.45;
        this.out.connect(this.ctx.destination);
        const n = this.ctx.sampleRate;
        this.noise = this.ctx.createBuffer(1, n, n);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try { this.win.localStorage?.setItem(MUTE_KEY, this.muted ? '1' : '0'); } catch { /* ignore */ }
    return this.muted;
  }

  play(events: readonly GameEvent[]): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || events.length === 0) return;
    for (const cue of cuesFor(events)) this.cue(cue);
  }

  private tone(from: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.out!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private hiss(dur: number, filter: BiquadFilterType, from: number, to: number, vol: number, delay = 0): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise;
    f.type = filter;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private cue(c: Cue): void {
    switch (c) {
      case 'hit-light': this.hiss(0.06, 'bandpass', 2600, 1800, 0.5); this.tone(220, 110, 0.06, 'sine', 0.5); break;
      case 'hit-medium': this.hiss(0.09, 'bandpass', 1800, 1000, 0.6); this.tone(170, 80, 0.09, 'triangle', 0.6); break;
      case 'hit-heavy':
        this.hiss(0.15, 'lowpass', 2200, 600, 0.8); this.tone(130, 50, 0.16, 'triangle', 0.8); this.tone(65, 40, 0.22, 'sine', 0.6);
        break;
      case 'block': this.hiss(0.045, 'highpass', 3500, 2500, 0.35); this.tone(1100, 850, 0.035, 'square', 0.1); break;
      case 'swing-light': this.hiss(0.07, 'bandpass', 900, 2200, 0.12); break;
      case 'swing-medium': this.hiss(0.1, 'bandpass', 700, 2000, 0.16); break;
      case 'swing-heavy': this.hiss(0.14, 'bandpass', 500, 1800, 0.2); break;
      case 'jump': this.tone(260, 420, 0.07, 'sine', 0.1); break;
      case 'land': this.tone(120, 60, 0.07, 'sine', 0.25); this.hiss(0.05, 'lowpass', 700, 300, 0.15); break;
      case 'knockdown': this.tone(90, 38, 0.28, 'sine', 0.7); this.hiss(0.22, 'lowpass', 600, 200, 0.45, 0.04); break;
      case 'grab': this.hiss(0.05, 'bandpass', 1000, 700, 0.3); this.tone(200, 140, 0.06, 'square', 0.12); break;
      case 'ko': this.tone(110, 32, 0.7, 'triangle', 0.8); this.hiss(0.45, 'lowpass', 1200, 150, 0.6); break;
      case 'super': this.tone(220, 880, 0.35, 'sawtooth', 0.15); this.tone(330, 1320, 0.35, 'square', 0.06); break;
      case 'clash': this.tone(1400, 1250, 0.22, 'triangle', 0.3); this.tone(2100, 1950, 0.16, 'sine', 0.18); break;
      case 'fight': this.tone(523, 523, 0.12, 'square', 0.12); this.tone(784, 784, 0.22, 'square', 0.12, 0.12); break;
      case 'dizzy': this.tone(700, 420, 0.3, 'sine', 0.15); this.tone(560, 340, 0.3, 'sine', 0.1, 0.08); break;
    }
  }
}
