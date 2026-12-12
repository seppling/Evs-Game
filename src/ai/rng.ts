/** Small seeded random generator (mulberry32). The CPU uses this, never Math.random, so a seed replays exactly. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }

  /** A number in [0, 1). */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  chance(p: number): boolean { return this.next() < p; }

  /** A whole number from min to max, both included. */
  int(min: number, max: number): number { return min + Math.floor(this.next() * (max - min + 1)); }

  pick<T>(items: readonly T[]): T | undefined { return items.length ? items[Math.floor(this.next() * items.length)] : undefined; }

  /** Picks one option by weight; options with weight 0 or less never come up. */
  weighted<T>(options: readonly (readonly [number, T])[]): T | undefined {
    const total = options.reduce((sum, [w]) => sum + Math.max(0, w), 0);
    if (total <= 0) return undefined;
    let r = this.next() * total;
    for (const [w, v] of options) {
      if (w <= 0) continue;
      r -= w;
      if (r < 0) return v;
    }
    return options.filter(([w]) => w > 0).at(-1)?.[1];
  }
}
