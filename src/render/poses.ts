import { AIR_RESET, KNOCKDOWN, ROUND_INTRO_TICKS, THROW } from '../engine/constants';
import type { FighterDef, FighterState } from '../engine/types';

/** How one fighter's art plays the game. Frame names are the art's file names without `.png`. */
export interface ArtTable {
  /**
   * Smoother animation for a move: keyed by the move's animation name (its first frame's sprite without the `_NN`),
   * one list per frame of the move data, played evenly across that frame's ticks. A move without an entry shows
   * each data frame's own sprite.
   */
  moves: Readonly<Record<string, readonly (readonly string[])[]>>;
  /** Art that isn't drawn yet, shown as a pose that is. */
  standIns: Readonly<Record<string, string>>;
  /** The walk loop, going forward, for art with more (or fewer) than the usual four frames. */
  walk?: readonly string[];
}

export const EMPTY_ART_TABLE: ArtTable = { moves: {}, standIns: {} };

const animName = (sprite: string): string => sprite.replace(/_\d+$/, '');
const seq = (anim: string, ...ns: number[]): string[] => ns.map((n) => `${anim}_${String(n).padStart(2, '0')}`);

/** Plays `frames` evenly across `total` ticks; t is the tick within them. */
function spread(frames: readonly string[], t: number, total: number): string {
  const i = Math.floor((Math.max(0, t) * frames.length) / Math.max(1, total));
  return frames[Math.min(frames.length - 1, i)]!;
}
const loop = (frames: readonly string[], t: number, each: number): string => frames[Math.floor(t / each) % frames.length]!;
const hold = (frames: readonly string[], t: number, each: number): string => frames[Math.min(frames.length - 1, Math.floor(t / each))]!;

const IDLE = seq('idle', 1, 2, 3, 2);
const WALK = seq('walk', 1, 2, 3, 4);
const INTRO = seq('intro', 1, 2, 3, 4);
const FLIP = seq('jump-flip', 1, 2);
const DIZZY = seq('dizzy', 1, 2, 3, 2);
const GETUP = seq('getup', 1, 2, 3);
const AIR_RESET_FRAMES = ['knockdown_01', 'jump-flip_02', 'jump-flip_01', 'jump_03'];
const HEAVY_HITSTUN = 20;

function airFrame(f: FighterState): string {
  const p = f.arc ? f.arc.t / Math.max(1, f.arc.duration) : 0.5;
  if (p < 0.15) return 'jump_01';
  if (p >= 0.8) return 'jump_03';
  return f.jumpDir === 1 ? loop(FLIP, f.arc?.t ?? 0, 8) : 'jump_02';
}

function attackFrame(f: FighterState, def: FighterDef, table: ArtTable): string {
  const move = f.moveId ? def.moves[f.moveId] : undefined;
  if (!move || move.frames.length === 0) return 'idle_01';
  const anim = table.moves[animName(move.frames[0]!.sprite)];
  let start = 0;
  for (let i = 0; i < move.frames.length; i++) {
    const fr = move.frames[i]!;
    if (f.actionTick < start + fr.ticks) {
      const frames = anim?.[i];
      return frames && frames.length > 0 ? spread(frames, f.actionTick - start, fr.ticks) : fr.sprite;
    }
    start += fr.ticks;
  }
  return move.frames[move.frames.length - 1]!.sprite;
}

/** The art frame a fighter shows now, by its art's names (before stand-ins). */
export function poseFrame(f: FighterState, def: FighterDef, table: ArtTable): string {
  const t = f.actionTick;
  switch (f.action) {
    case 'intro': return hold(INTRO, t, ROUND_INTRO_TICKS / INTRO.length);
    case 'idle': return loop(IDLE, t, 10);
    case 'walkForward': return loop(table.walk ?? WALK, t, 8);
    case 'walkBack': return loop([...(table.walk ?? WALK)].reverse(), t, 8);
    case 'crouch': return t < 4 ? 'crouch_01' : 'crouch_02';
    case 'prejump': case 'landing': return 'crouch_01';
    case 'air': return airFrame(f);
    case 'attack': return attackFrame(f, def, table);
    case 'guard': return f.crouching ? 'block-crouch_01' : t < 3 ? 'block-stand_01' : 'block-stand_02';
    case 'blockstun': return f.crouching ? 'block-crouch_01' : 'block-hit_01';
    case 'hitstun': {
      if (f.crouching) return 'hit-crouch_01';
      const total = t + f.stunTicks;
      return spread(total >= HEAVY_HITSTUN ? seq('hit-heavy', 1, 2) : seq('hit-light', 1, 2), t, total);
    }
    case 'knockdown': return f.arc && f.arc.t < f.arc.duration * 0.75 ? 'knockdown_01' : 'knockdown_02';
    case 'down': return t < 8 ? 'knockdown_02' : 'knockdown_03';
    case 'getup': return spread(GETUP, t, KNOCKDOWN.getupTicks);
    case 'airReset': return spread(AIR_RESET_FRAMES, t, AIR_RESET.ticks);
    case 'throwing': return t < 8 ? 'throw_02' : t < THROW.hitTick ? 'throw_03' : t < THROW.hitTick + 5 ? 'throw_04' : 'throw_05';
    case 'thrown': return t < THROW.hitTick ? 'hit-heavy_01' : 'knockdown_01';
    case 'dizzy': return loop(DIZZY, t, 10);
    case 'win': return t < 40 ? 'win_02' : t < 110 ? 'win_03' : 'win_01';
    case 'lose': return 'lose_01';
  }
}

/**
 * The frame to draw for `name`: itself if the art has it, else its stand-in (following a short chain),
 * else the first frame of the same animation. Null when none exists: draw the placeholder instead.
 */
export function resolveFrame(name: string, has: (frame: string) => boolean, table: ArtTable): string | null {
  let cur: string | undefined = name;
  for (let hops = 0; cur !== undefined && hops < 4; hops++) {
    if (has(cur)) return cur;
    cur = table.standIns[cur];
  }
  const first = `${animName(name)}_01`;
  return has(first) ? first : null;
}
