import { KNOCKDOWN, ROUND_INTRO_TICKS, THROW } from '../engine/constants';
import type { FighterDef, FighterState, Strength } from '../engine/types';

/** name: [x, y, w, h, anchorX, anchorY] in atlas pixels; the anchor is relative to the frame. */
export type AtlasFrames = Readonly<Record<string, readonly [number, number, number, number, number, number]>>;

/** A fighter's drawn art: one atlas image, and which of its frames each move shows. */
export interface FighterArt {
  /** Atlas image URL, relative to the page. */
  image: string;
  frames: AtlasFrames;
  /** World units per atlas pixel. */
  scale: number;
  /**
   * Keyed by a move's sprite name without its _NN number (stand-light-punch, mohawk-ram…).
   * One list of art frames per frame of the move, spread evenly over that frame's ticks.
   */
  moves: Readonly<Record<string, readonly (readonly string[])[]>>;
}

/** Picks from `frames` by how far through `total` ticks `t` is. */
function spread(frames: readonly string[], t: number, total: number): string {
  const i = total > 0 ? Math.floor((Math.max(0, t) * frames.length) / total) : 0;
  return frames[Math.min(frames.length - 1, i)]!;
}

/** Loops `frames`, `each` ticks per frame. */
function loop(frames: readonly string[], t: number, each: number): string {
  return frames[Math.floor(Math.max(0, t) / each) % frames.length]!;
}

/** The art frame for a fighter in an attack, from the move table; null if the move has no art. */
function moveFrame(f: FighterState, def: FighterDef, art: FighterArt): string | null {
  const move = f.moveId ? def.moves[f.moveId] : undefined;
  if (!move) return null;
  const base = move.frames[0]!.sprite.replace(/_\d+$/, '');
  const table = art.moves[base];
  let start = 0;
  for (let i = 0; i < move.frames.length; i++) {
    const fr = move.frames[i]!;
    if (f.actionTick < start + fr.ticks) {
      const frames = table?.[i];
      if (frames && frames.length > 0) return spread(frames, f.actionTick - start, fr.ticks);
      return art.frames[fr.sprite] ? fr.sprite : null;
    }
    start += fr.ticks;
  }
  // Past the last frame (an air move still falling): hold the move's last pose.
  const last = table?.[table.length - 1];
  return last?.[last.length - 1] ?? null;
}

const IDLE = ['idle_01', 'idle_02', 'idle_03', 'idle_02'];
const WALK = ['walk_01', 'walk_02', 'walk_03', 'walk_04'];
const WALK_BACK = [...WALK].reverse();
const DIZZY = ['dizzy_01', 'dizzy_02', 'dizzy_03'];
const INTRO = ['intro_01', 'intro_02', 'intro_03', 'intro_04'];
const THROWING = ['throw_02', 'throw_03', 'throw_04', 'throw_04', 'throw_05'];

/**
 * Which atlas frame to draw for a fighter this tick. Pure: depends only on the state.
 * `hitTaken` is the strength of the last hit the fighter took (for light or heavy hit poses).
 */
export function animFrame(f: FighterState, def: FighterDef, art: FighterArt, hitTaken: Strength | null = null): string {
  const t = f.actionTick;
  const arcProgress = f.arc ? f.arc.t / Math.max(1, f.arc.duration) : 0;
  switch (f.action) {
    case 'intro': return spread(INTRO, t, ROUND_INTRO_TICKS - 20);
    case 'idle': return loop(IDLE, t, 12);
    case 'walkForward': return loop(WALK, t, 8);
    case 'walkBack': return loop(WALK_BACK, t, 8);
    case 'crouch': return t < 4 ? 'crouch_01' : 'crouch_02';
    case 'prejump': case 'landing': return 'crouch_01';
    case 'guard': return f.crouching ? 'crouch_02' : 'block-stand_02';
    case 'blockstun': return f.crouching ? 'crouch_02' : 'block-hit_01';
    case 'hitstun': {
      if (f.y > 0 || f.arc) return arcProgress < 0.5 ? 'hit-heavy_01' : 'hit-heavy_02';
      if (f.crouching) return 'crouch_01';
      const frames = hitTaken === 'heavy' ? ['hit-heavy_01', 'hit-heavy_02'] : ['hit-light_01', 'hit-light_02'];
      return spread(frames, t, t + f.stunTicks);
    }
    case 'air': {
      if (f.jumpDir === 0) return arcProgress < 0.25 ? 'jump_01' : arcProgress < 0.7 ? 'jump_02' : 'jump_03';
      return arcProgress < 0.2 ? 'jump_01' : arcProgress < 0.45 ? 'jump-flip_01' : arcProgress < 0.7 ? 'jump-flip_02' : 'jump_03';
    }
    case 'attack': return moveFrame(f, def, art) ?? 'idle_01';
    case 'knockdown': return t < KNOCKDOWN.fallTicks / 2 ? 'knockdown_01' : 'knockdown_02';
    case 'down': return 'knockdown_03';
    case 'getup': return spread(['getup_01', 'getup_02', 'getup_03'], t, KNOCKDOWN.getupTicks);
    case 'airReset': return arcProgress < 0.75 ? loop(['jump-flip_01', 'jump-flip_02'], t, 6) : 'jump_03';
    case 'throwing': return spread(THROWING, t, THROW.duration);
    case 'thrown': return t < 8 ? 'hit-heavy_01' : 'hit-heavy_02';
    case 'dizzy': return loop(DIZZY, t, 10);
    case 'win': return t < 40 ? 'win_01' : t < 70 ? 'win_02' : 'win_03';
    case 'lose': return 'lose_01';
  }
}
