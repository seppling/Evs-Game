import { METER_MAX, SUB, THROW } from '../engine/constants';
import { isActionable } from '../engine/fighter';
import type { Defs, Facing, FighterDef, FighterState, MatchState, MoveDef, MoveFlag, PlayerIndex } from '../engine/types';
import { CHARGE_TICKS, type Motion } from '../input/motions';
import { btn, type Button, type InputButton, type RawInput } from '../input/types';
import { Rng } from './rng';

/**
 * The CPU opponent (spec section 11). It produces raw input each tick, exactly like a gamepad,
 * and plays motion inputs back as short input sequences, so it follows the same rules as a person.
 * It sees its opponent `delay` ticks late. It never touches the engine state.
 */

export type CpuLevel = 'easy' | 'medium' | 'hard';
export const CPU_LEVELS: readonly CpuLevel[] = ['easy', 'medium', 'hard'];

export interface LevelData {
  /** Ticks late that it sees the opponent. */
  delay: number;
  /** Chances of blocking a seen attack, anti-airing a jump, going for a combo, and breaking a throw. */
  block: number; antiAir: number; combo: number; tech: number;
  /** Chance of pausing between plans, and how keen it is to attack (scales attack choices). */
  hesitate: number; aggression: number;
  /** Ticks between button mashes when dizzy, and the shortest gap between its own projectiles. */
  mash: number; fireballGap: number;
}

export const LEVELS: Readonly<Record<CpuLevel, LevelData>> = {
  easy: { delay: 25, block: 0.3, antiAir: 0.2, combo: 0.1, tech: 0, hesitate: 0.45, aggression: 0.4, mash: 8, fireballGap: 180 },
  medium: { delay: 15, block: 0.6, antiAir: 0.5, combo: 0.35, tech: 0.1, hesitate: 0.15, aggression: 0.8, mash: 4, fireballGap: 60 },
  hard: { delay: 8, block: 0.85, antiAir: 0.8, combo: 0.7, tech: 0.3, hesitate: 0.05, aggression: 1.2, mash: 2, fireballGap: 0 },
};

/** Preferred distance (units between the fighters' centres). Fighters not listed: keep-away if they have a projectile. */
export const STYLES: Readonly<Record<string, { range: number }>> = {
  'mohawk-man': { range: 320 },
  'spin-kicker': { range: 140 },
};

/** Facing-relative numpad direction (6 = toward the opponent) and buttons, held for `ticks`. */
export interface Step { dir: number; buttons?: InputButton[]; ticks: number }

type PlanKind = 'walk' | 'wait' | 'block' | 'attack';
interface Plan { kind: PlanKind; steps: Step[]; at: number; left: number; stopAt?: { near?: number; far?: number } }

const SEQUENCES: Record<'qcf' | 'qcb' | 'dp' | 'qcf2', number[]> = {
  qcf: [2, 3, 6], qcb: [2, 1, 4], dp: [6, 2, 3], qcf2: [2, 3, 6, 2, 3, 6],
};

/** A motion input followed by `button`, two ticks per direction, then a tick of neutral so the next press is new. */
export function motionSteps(motion: Motion, button: InputButton): Step[] {
  if (motion === 'chargeBack') return [{ dir: 4, ticks: CHARGE_TICKS + 2 }, { dir: 6, buttons: [button], ticks: 2 }, { dir: 5, ticks: 1 }];
  if (motion === 'chargeDown') return [{ dir: 2, ticks: CHARGE_TICKS + 2 }, { dir: 8, buttons: [button], ticks: 2 }, { dir: 5, ticks: 1 }];
  const dirs = SEQUENCES[motion];
  return [
    ...dirs.slice(0, -1).map((dir) => ({ dir, ticks: 2 })),
    { dir: dirs[dirs.length - 1]!, buttons: [button], ticks: 2 },
    { dir: 5, ticks: 1 },
  ];
}

/**
 * Crouching medium kick, then a special motion timed so its button lands in the kick's hitstop:
 * if the kick connects, the special cancels out of it; if it misses, nothing comes out (as for a person).
 */
export function comboSteps(motion: Motion, button: InputButton): Step[] {
  return [{ dir: 2, buttons: ['MK'], ticks: 2 }, { dir: 2, ticks: 5 }, ...motionSteps(motion, button)];
}

/** Turns a facing-relative step into world-relative raw input. */
export function stepInput(dir: number, buttons: readonly InputButton[] | undefined, facing: Facing): RawInput {
  const rx = ((dir - 1) % 3) - 1;
  const y = dir <= 3 ? -1 : dir >= 7 ? 1 : 0;
  return { x: (rx === 0 ? 0 : rx * facing) as -1 | 0 | 1, y, buttons: buttons?.length ? btn(...buttons) : 0, start: false };
}

interface SpecialInfo { id: string; motion: Motion; button: Button; move: MoveDef }

/** What a fighter can do, read from its move list so new fighters need no CPU code. */
export interface Kit { specials: SpecialInfo[]; fireballs: SpecialInfo[]; antiAirs: SpecialInfo[]; passThrough: SpecialInfo[]; superMove: SpecialInfo | null }

export function kitOf(def: FighterDef): Kit {
  const specials: SpecialInfo[] = [];
  let superMove: SpecialInfo | null = null;
  for (const [id, move] of Object.entries(def.moves)) {
    const motion = move.input.motion;
    if (!motion) continue;
    const b = move.input.button;
    const button: Button = b === 'P' ? 'HP' : b === 'K' ? 'HK' : b;
    if (move.kind === 'special') specials.push({ id, motion, button, move });
    if (move.kind === 'super') superMove = { id, motion, button, move };
  }
  const flagged = (flag: MoveFlag) => specials.filter((s) => s.move.frames.some((f) => f.flags?.includes(flag)));
  return {
    specials,
    fireballs: specials.filter((s) => s.move.projectile),
    antiAirs: specials.filter((s) => s.motion === 'dp' || s.move.frames.some((f) => f.leap && f.flags?.includes('strikeInvuln'))),
    passThrough: flagged('projectileInvuln'),
    superMove,
  };
}

/** How far forward (units from the centre) a move's hitboxes reach. */
export function reach(move: MoveDef | undefined): number {
  if (!move) return 0;
  return move.frames.reduce((r, f) => (f.hitbox ? Math.max(r, f.hitbox.x + f.hitbox.w) : r), 0);
}

/** Tick at which the move stops having hitboxes (its startup plus active frames). */
function activeEnd(move: MoveDef): number {
  let t = 0, end = 0;
  for (const f of move.frames) {
    t += f.ticks;
    if (f.hitbox || f.spawnProjectile) end = t;
  }
  return end;
}

const totalTicks = (move: MoveDef) => move.frames.reduce((t, f) => t + f.ticks, 0);

const HURT: ReadonlySet<FighterState['action']> = new Set(['hitstun', 'knockdown', 'down', 'getup', 'airReset', 'thrown']);
const OPEN: ReadonlySet<FighterState['action']> = new Set(['landing', 'dizzy', 'getup']);

const POKES = ['stand-lp', 'crouch-lp', 'crouch-lk', 'stand-mp', 'stand-mk', 'crouch-mk', 'stand-hp', 'stand-hk', 'crouch-hk'] as const;

export class Cpu {
  private readonly rng: Rng;
  private readonly lv: LevelData;
  private seen: MatchState[] = [];
  private plan: Plan | null = null;
  private kit: Kit | null = null;
  private keys = { attack: '', jump: '', projectile: '', thrown: '' };
  private tech = 0;
  private lastFireball = -Infinity;

  /** `tune` overrides the level's numbers (for tests). */
  constructor(readonly me: PlayerIndex, readonly level: CpuLevel, seed: number, tune: Partial<LevelData> = {}) {
    this.rng = new Rng(seed);
    this.lv = { ...LEVELS[level], ...tune };
  }

  /** The raw input for this tick, given the state the tick will run from. */
  next(s: MatchState, defs: Defs): RawInput {
    this.seen.push(s);
    while (this.seen.length > this.lv.delay + 1) this.seen.shift();
    const view = this.seen[0]!;
    const me = s.fighters[this.me], def = defs[this.me];
    const opp = view.fighters[1 - this.me]!, oppDef = defs[1 - this.me]!;
    this.kit ??= kitOf(def);
    const neutral = stepInput(5, undefined, me.facing);

    if (s.phase !== 'fight') {
      this.plan = null;
      return neutral;
    }
    // During a super flash nothing reads input; keep the plan where it is.
    if (s.freeze) return neutral;

    if (me.action === 'dizzy') {
      this.plan = null;
      const flip = Math.floor(s.tick / this.lv.mash) % 2 === 0;
      return stepInput(flip ? 4 : 6, [flip ? 'LP' : 'LK'], me.facing);
    }
    if (me.action === 'thrown') {
      this.plan = null;
      const key = `${s.tick - me.actionTick}`;
      if (key !== this.keys.thrown) {
        this.keys.thrown = key;
        this.tech = this.rng.chance(this.lv.tech) ? 2 : 0;
      }
      if (this.tech > 0) {
        this.tech--;
        return stepInput(5, ['THROW'], me.facing);
      }
      return neutral;
    }
    if (HURT.has(me.action)) {
      this.plan = null;
      return neutral;
    }
    if (me.action === 'blockstun') {
      // Keep blocking, and for a moment after, in case more is coming.
      this.plan = this.hold('block', me.crouching ? 1 : 4, 8);
    }

    const dist = Math.abs(opp.x - me.x) / SUB;
    if (isActionable(me) && (!this.plan || this.plan.kind === 'walk' || this.plan.kind === 'wait')) {
      const reaction = this.react(view, me, opp, oppDef, dist);
      if (reaction) this.plan = reaction;
    }
    if (this.plan?.stopAt) {
      const { near, far } = this.plan.stopAt;
      if ((near !== undefined && dist <= near) || (far !== undefined && dist >= far)) this.plan = null;
    }
    if (!this.plan && isActionable(me)) this.plan = this.decide(s, me, def, opp, oppDef, dist);
    if (!this.plan) return neutral;

    const step = this.plan.steps[this.plan.at]!;
    const out = stepInput(step.dir, step.buttons, me.facing);
    if (--this.plan.left <= 0) {
      this.plan.at++;
      const nextStep = this.plan.steps[this.plan.at];
      if (nextStep) this.plan.left = nextStep.ticks;
      else this.plan = null;
    }
    return out;
  }

  private make(kind: PlanKind, steps: Step[], stopAt?: Plan['stopAt']): Plan {
    return { kind, steps, at: 0, left: steps[0]?.ticks ?? 1, ...(stopAt ? { stopAt } : {}) };
  }

  private hold(kind: PlanKind, dir: number, ticks: number, stopAt?: Plan['stopAt']): Plan {
    return this.make(kind, [{ dir, ticks: Math.max(1, ticks) }], stopAt);
  }

  private press(dir: number, button: InputButton): Plan {
    return this.make('attack', [{ dir, buttons: [button], ticks: 2 }, { dir: 5, ticks: 1 }]);
  }

  private special(sp: SpecialInfo): Plan {
    return this.make('attack', motionSteps(sp.motion, sp.button));
  }

  /** A special of the same base move at a random strength. */
  private anyStrength(sp: SpecialInfo): SpecialInfo {
    const base = sp.id.replace(/-(light|medium|heavy)$/, '');
    return this.rng.pick(this.kit!.specials.filter((s) => s.id.startsWith(`${base}-`))) ?? sp;
  }

  /** Things it saw happen that it may respond to right away. */
  private react(view: MatchState, me: FighterState, opp: FighterState, oppDef: FighterDef, dist: number): Plan | null {
    const kit = this.kit!, lv = this.lv, rng = this.rng;

    // A jump coming in: anti-air or block standing.
    const jumping = opp.arc && (opp.action === 'air' || (opp.action === 'attack' && !!opp.moveId?.startsWith('jump-')));
    if (jumping && opp.arc && dist < 230) {
      const key = `${view.tick - opp.arc.t}`;
      if (key !== this.keys.jump) {
        this.keys.jump = key;
        const towardMe = Math.sign(opp.arc.vx) === Math.sign(me.x - opp.x) || dist < 120;
        if (towardMe) {
          if (rng.chance(lv.antiAir)) {
            const aa = rng.pick(kit.antiAirs);
            return aa ? this.special(this.anyStrength(aa)) : this.press(5, 'HP');
          }
          if (rng.chance(lv.block)) return this.hold('block', 4, opp.arc.duration - opp.arc.t + 8);
        }
      }
    }

    // An attack on the ground that can still hit (one that already connected is old news: hitstop pauses its clock).
    if (opp.action === 'attack' && opp.moveId && opp.y === 0 && !opp.hasHit) {
      const move = oppDef.moves[opp.moveId];
      if (move && opp.actionTick < activeEnd(move) && dist < reach(move) + 120) {
        const key = `${view.tick - opp.actionTick}:${opp.moveId}`;
        if (key !== this.keys.attack) {
          this.keys.attack = key;
          if (rng.chance(lv.block)) {
            const level = move.frames.find((f) => f.hitbox)?.hit?.level ?? move.hit.level;
            return this.hold('block', level === 'overhead' ? 4 : 1, activeEnd(move) - opp.actionTick + 8);
          }
        }
      }
    }

    // A projectile on its way.
    for (const p of view.projectiles) {
      if (p.owner === this.me || p.vx === 0 || Math.sign(p.vx) !== Math.sign(me.x - p.x)) continue;
      const pDef = oppDef.moves[p.moveId]?.projectile;
      const arrives = Math.abs(me.x - p.x) / Math.abs(p.vx) - lv.delay;
      if (!pDef || arrives > 26) continue;
      const key = `${view.tick - (pDef.lifetime - p.ticksLeft)}:${p.moveId}`;
      if (key === this.keys.projectile) continue;
      this.keys.projectile = key;
      const mine = view.projectiles.some((q) => q.owner === this.me) || view.tick - this.lastFireball < lv.fireballGap;
      const choice = rng.weighted<() => Plan>([
        [lv.block, () => this.hold('block', 4, Math.max(10, arrives + 12))],
        [arrives > 12 ? 0.25 : 0, () => this.make('attack', [{ dir: 9, ticks: 4 }, { dir: 5, ticks: 1 }])],
        [kit.passThrough.length ? 0.35 : 0, () => this.special(this.anyStrength(rng.pick(kit.passThrough)!))],
        [kit.fireballs.length && !mine ? 0.25 : 0, () => {
          this.lastFireball = view.tick;
          return this.special(this.anyStrength(rng.pick(kit.fireballs)!));
        }],
        [1 - lv.block, () => this.hold('wait', 5, 1)],
      ]);
      return choice ? choice() : null;
    }
    return null;
  }

  /** Picks the next plan in neutral. */
  private decide(s: MatchState, me: FighterState, def: FighterDef, opp: FighterState, oppDef: FighterDef, dist: number): Plan | null {
    const kit = this.kit!, lv = this.lv, rng = this.rng;
    if (rng.chance(lv.hesitate)) return this.hold('wait', 5, rng.int(6, 20));
    const range = STYLES[def.id]?.range ?? (kit.fireballs.length ? 320 : 140);
    const mine = s.projectiles.some((p) => p.owner === this.me) || s.tick - this.lastFireball < lv.fireballGap;
    const oppMove = opp.moveId ? oppDef.moves[opp.moveId] : undefined;
    const oppOpen = OPEN.has(opp.action) || (opp.action === 'attack' && !!oppMove && opp.actionTick >= activeEnd(oppMove)
      && totalTicks(oppMove) - opp.actionTick > 8);
    const oppDown = opp.action === 'down' || opp.action === 'knockdown';
    const pokes = POKES.filter((id) => reach(def.moves[id]) + 30 >= dist);
    const canThrow = dist <= THROW.range - 4 && opp.y === 0 && !['hitstun', 'blockstun', 'down', 'knockdown', 'getup'].includes(opp.action);
    const fullMeter = me.meter >= METER_MAX && !!kit.superMove;
    const poke = (): Plan => {
      const [stance, b] = rng.pick(pokes)!.split('-') as ['stand' | 'crouch', string];
      return this.press(stance === 'crouch' ? 2 : 5, b.toUpperCase() as Button);
    };

    const a = lv.aggression;
    const options: [number, () => Plan | null][] = [
      // Movement.
      [dist > range + 40 ? 4 : 0, () => this.hold('walk', 6, rng.int(12, 30), { near: range })],
      [dist < range - 90 ? 2 : 0, () => this.hold('walk', 4, rng.int(10, 24), { far: range })],
      [dist > 160 && dist < 420 && !oppDown ? a : 0, () => this.jumpIn()],
      [1, () => this.hold('wait', 5, rng.int(4, 14))],
      [dist < 220 ? 2 * lv.block : 0.3, () => this.hold('block', 1, rng.int(12, 30))],
      // Zoning.
      [kit.fireballs.length && !mine && dist > 200 ? (range > 200 ? 4 : 1.5) * a : 0, () => {
        this.lastFireball = s.tick;
        return this.special(this.anyStrength(rng.pick(kit.fireballs)!));
      }],
      // Up close.
      [pokes.length && !oppDown ? (oppOpen ? 6 : 3) * a : 0, poke],
      [canThrow ? (oppOpen ? 3 : 2) * a : 0, () => this.press(rng.chance(0.3) ? 4 : 5, 'THROW')],
      [dist < 150 && !oppDown ? 4 * lv.combo * a * (oppOpen ? 2 : 1) : 0, () => this.combo(def)],
      [fullMeter && dist < 220 && !oppDown ? (oppOpen ? 6 : 2) * a : 0, () => this.special(kit.superMove!)],
      [kit.specials.length && dist < 260 && !oppDown ? a : 0, () => {
        const sp = rng.pick(kit.specials.filter((x) => !(mine && x.move.projectile)));
        if (sp?.move.projectile) this.lastFireball = s.tick;
        return sp ? this.special(sp) : null;
      }],
    ];
    return rng.weighted(options)?.() ?? null;
  }

  private jumpIn(): Plan {
    const b: Button = this.rng.chance(0.5) ? 'HK' : 'HP';
    return this.make('attack', [{ dir: 9, ticks: 4 }, { dir: 5, ticks: this.rng.int(16, 22) }, { dir: 5, buttons: [b], ticks: 2 }, { dir: 5, ticks: 1 }]);
  }

  /** A crouching medium kick cancelled into a special. */
  private combo(def: FighterDef): Plan {
    const sp = this.rng.pick(this.kit!.specials.filter((x) => x.motion === 'qcf' || x.motion === 'qcb'));
    if (!sp || !def.moves['crouch-mk']) return this.press(2, 'MK');
    return this.make('attack', comboSteps(sp.motion, sp.button));
  }
}
