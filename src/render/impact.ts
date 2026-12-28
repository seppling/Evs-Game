import type { Action, FighterState, GameEvent } from '../engine/types';

/** Actions of a fighter who has just been hit or has blocked; they shake while the hit freezes. */
const REACTING: ReadonlySet<Action> = new Set(['hitstun', 'blockstun', 'knockdown', 'airReset']);
/** World units the fighter who was hit shakes from side to side during hitstop. */
export const HIT_SHAKE = 4;

/** Sideways offset for a fighter frozen by a hit they took (alternating each tick), else 0. */
export function hitShake(f: FighterState): number {
  if (f.hitstop <= 0 || !REACTING.has(f.action)) return 0;
  return f.hitstop % 2 === 0 ? HIT_SHAKE : -HIT_SHAKE;
}

/** How hard (world units) each kind of moment shakes the screen. */
const SHAKE: { heavyHit: number; knockdown: number; ko: number; clash: number } = { heavyHit: 5, knockdown: 7, ko: 12, clash: 4 };
const SHAKE_TICKS = 10;

/** A short screen shake on heavy hits, knockdowns, clashes and KOs, fading out over a few ticks. */
export class ScreenShake {
  private strength = 0;
  private age = SHAKE_TICKS;

  add(events: readonly GameEvent[]): void {
    for (const e of events) {
      const s = e.type === 'ko' ? SHAKE.ko : e.type === 'knockdown' ? SHAKE.knockdown : e.type === 'clash' ? SHAKE.clash
        : e.type === 'hit' && e.strength === 'heavy' ? SHAKE.heavyHit : 0;
      if (s > 0 && (this.age >= SHAKE_TICKS || s >= this.current())) {
        this.strength = s;
        this.age = 0;
      }
    }
  }

  tick(): void { if (this.age < SHAKE_TICKS) this.age++; }

  clear(): void { this.age = SHAKE_TICKS; }

  private current(): number { return this.strength * (1 - this.age / SHAKE_TICKS); }

  /** The camera offset for this tick: alternating sides, fading to nothing. */
  offset(tick: number): { x: number; y: number } {
    if (this.age >= SHAKE_TICKS) return { x: 0, y: 0 };
    const a = this.current();
    return { x: tick % 2 === 0 ? a : -a, y: tick % 4 < 2 ? a * 0.5 : -a * 0.5 };
  }
}
