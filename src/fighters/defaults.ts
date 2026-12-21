import { SIZE_SCALE, THROW } from '../engine/constants';
import { normalMoveId, strengthMoveId } from '../engine/moves';
import type { Box, FighterDef, HitLevel, HitProps, MoveDef, MoveFlag, MoveFrame, MoveId, ProjectileDef, Stance, Strength } from '../engine/types';
import type { Motion } from '../input/motions';
import { BUTTONS, type Button } from '../input/types';

export { normalMoveId };

/** Everything a fighter file provides; boxes and normals come from the shared template. */
export type FighterBase = Omit<FighterDef,
  'pushbox' | 'airPushbox' | 'standingHurtboxes' | 'crouchingHurtboxes' | 'airHurtboxes' | 'moves' | 'specialSlots'>;

/** One frame of a special move, authored for a medium fighter; the builder scales it and adds hurtboxes. */
export interface SpecialFrameSpec {
  sprite: string; ticks: number; body: Stance; hitbox?: Box; hitGroup?: number; hit?: Partial<HitProps>;
  velocity?: { x: number; y: number }; flags?: MoveFlag[]; leap?: { height: number; duration: number; forward: number };
  spawnProjectile?: boolean;
}

export interface SpecialSpec {
  id: string; name: string; kind: 'special' | 'super'; motion: Motion; group: 'P' | 'K';
  build(strength: Strength): {
    frames: SpecialFrameSpec[]; hit: Omit<HitProps, 'chip' | 'meterGain' | 'strength'>; landing?: number; projectile?: ProjectileDef;
  };
}

// ---- Template boxes for a medium (300-unit) fighter. By convention, stance lists are [body, head].
// Sized to the drawn art (Mohawk Man's frames, measured from the belt): the body box covers the
// torso and hips, and the push box keeps two fighters' bodies just touching.
const PUSHBOX: Box = { x: -40, y: 0, w: 80, h: 260 };
const AIR_PUSHBOX: Box = { x: -30, y: 150, w: 60, h: 110 };
const STANDING: Box[] = [{ x: -45, y: 0, w: 90, h: 240 }, { x: -25, y: 240, w: 50, h: 60 }];
const CROUCHING: Box[] = [{ x: -50, y: 0, w: 100, h: 150 }, { x: -25, y: 150, w: 50, h: 45 }];
const AIR: Box[] = [{ x: -45, y: 30, w: 90, h: 170 }, { x: -25, y: 200, w: 50, h: 50 }];

// ---- Frame data by strength.
interface StrengthData {
  ground: [number, number, number]; jump: [number, number, number];
  damage: number; stun: number; groundStun: [number, number]; jumpStun: [number, number];
  hitstop: number; pushback: [number, number]; meterGain: number;
}
// Ground normals leave the attacker +2 on hit (heavies +1) and minus on block (light -2, medium -3,
// heavy -6), so blocking an attack gives the defender the next turn. Pushback is sized for the reach
// of the drawn art, so strings end after about as many hits as before.
const STRENGTH: Record<Strength, StrengthData> = {
  light: { ground: [4, 2, 6], jump: [4, 8, 6], damage: 30, stun: 20, groundStun: [10, 6], jumpStun: [14, 10], hitstop: 8, pushback: [35, 28], meterGain: 40 },
  medium: { ground: [6, 3, 12], jump: [6, 6, 10], damage: 60, stun: 45, groundStun: [17, 12], jumpStun: [18, 14], hitstop: 10, pushback: [50, 42], meterGain: 60 },
  heavy: { ground: [9, 4, 20], jump: [8, 6, 14], damage: 100, stun: 75, groundStun: [25, 18], jumpStun: [22, 18], hitstop: 12, pushback: [70, 56], meterGain: 80 },
};
const BUTTON_STRENGTH: Record<Button, Strength> = { LP: 'light', MP: 'medium', HP: 'heavy', LK: 'light', MK: 'medium', HK: 'heavy' };

interface NormalSpec { hitbox: Box; level: HitLevel; knockdown: boolean; sprite: string }
const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
/** Each hitbox ends a little short of where the art's fist or foot reaches on its active frame. */
const NORMALS: Record<Stance, Record<Button, NormalSpec>> = {
  stand: {
    LP: { hitbox: b(40, 185, 95, 35), level: 'mid', knockdown: false, sprite: 'stand-light-punch' },
    MP: { hitbox: b(40, 185, 115, 40), level: 'mid', knockdown: false, sprite: 'stand-medium-punch' },
    HP: { hitbox: b(40, 175, 115, 50), level: 'mid', knockdown: false, sprite: 'stand-heavy-punch' },
    LK: { hitbox: b(30, 100, 115, 50), level: 'mid', knockdown: false, sprite: 'stand-light-kick' },
    MK: { hitbox: b(60, 180, 155, 90), level: 'mid', knockdown: false, sprite: 'stand-medium-kick' },
    HK: { hitbox: b(60, 185, 160, 60), level: 'mid', knockdown: false, sprite: 'stand-heavy-kick' },
  },
  crouch: {
    LP: { hitbox: b(40, 115, 125, 35), level: 'mid', knockdown: false, sprite: 'crouch-light-punch' },
    MP: { hitbox: b(40, 110, 135, 40), level: 'mid', knockdown: false, sprite: 'crouch-medium-punch' },
    HP: { hitbox: b(20, 140, 90, 140), level: 'mid', knockdown: false, sprite: 'crouch-heavy-punch' },
    LK: { hitbox: b(40, 0, 125, 40), level: 'low', knockdown: false, sprite: 'crouch-light-kick' },
    MK: { hitbox: b(50, 0, 150, 45), level: 'low', knockdown: false, sprite: 'crouch-medium-kick' },
    HK: { hitbox: b(50, 0, 160, 45), level: 'low', knockdown: true, sprite: 'crouch-heavy-kick' },
  },
  air: {
    LP: { hitbox: b(40, 120, 140, 55), level: 'overhead', knockdown: false, sprite: 'jump-punch' },
    MP: { hitbox: b(40, 120, 140, 55), level: 'overhead', knockdown: false, sprite: 'jump-punch' },
    HP: { hitbox: b(30, 60, 110, 70), level: 'overhead', knockdown: false, sprite: 'jump-heavy-punch' },
    LK: { hitbox: b(30, 40, 135, 65), level: 'overhead', knockdown: false, sprite: 'jump-kick' },
    MK: { hitbox: b(30, 40, 135, 65), level: 'overhead', knockdown: false, sprite: 'jump-kick' },
    HK: { hitbox: b(40, 40, 140, 140), level: 'overhead', knockdown: false, sprite: 'jump-heavy-kick' },
  },
};

function scaleBox(box: Box, s: number): Box {
  return { x: Math.round(box.x * s), y: Math.round(box.y * s), w: Math.round(box.w * s), h: Math.round(box.h * s) };
}

function stanceBoxes(stance: Stance, s: number): Box[] {
  return (stance === 'stand' ? STANDING : stance === 'crouch' ? CROUCHING : AIR).map((bx) => scaleBox(bx, s));
}

function normalCancels(stance: Stance, button: Button, strength: Strength): MoveDef['cancels'] {
  if (stance === 'air') return [];
  if (strength === 'light') return ['special', 'super', 'chain'];
  if (strength === 'medium' || (stance === 'stand' && button === 'HP')) return ['special', 'super'];
  return [];
}

function buildNormal(stance: Stance, button: Button, s: number, hitboxOverride?: Box): MoveDef {
  const strength = BUTTON_STRENGTH[button];
  const sd = STRENGTH[strength];
  const spec = NORMALS[stance][button];
  const isAir = stance === 'air';
  const [startup, active, recovery] = isAir ? sd.jump : sd.ground;
  const [hitstun, blockstun] = isAir ? sd.jumpStun : sd.groundStun;
  const hitbox = scaleBox(hitboxOverride ?? spec.hitbox, s);
  const body = stanceBoxes(stance, s);
  const limb: Box = { x: hitbox.x, y: hitbox.y, w: hitbox.w - 15, h: hitbox.h };
  const recoverySprite = !isAir && strength === 'heavy' ? '_03' : '_01';
  const frames: MoveFrame[] = [
    { sprite: `${spec.sprite}_01`, ticks: startup, hurtboxes: body },
    { sprite: `${spec.sprite}_02`, ticks: active, hurtboxes: [...body, limb], hitbox },
    { sprite: `${spec.sprite}${recoverySprite}`, ticks: recovery, hurtboxes: [...body, limb] },
  ];
  return {
    kind: 'normal',
    name: normalMoveId(stance, button),
    input: { button, stance },
    frames,
    hit: {
      damage: sd.damage, chip: 0, stun: sd.stun, hitstun, blockstun, hitstop: sd.hitstop,
      pushback: isAir ? sd.pushback[1] : sd.pushback[0], level: spec.level, knockdown: spec.knockdown,
      meterGain: sd.meterGain, strength,
    },
    cancels: normalCancels(stance, button, strength),
  };
}

function buildThrow(back: boolean, s: number): MoveDef {
  const body = stanceBoxes('stand', s);
  return {
    kind: 'throw',
    name: back ? 'throw-back' : 'throw-forward',
    input: { stance: 'stand', button: 'LP' },
    frames: [
      { sprite: 'throw_01', ticks: THROW.startup, hurtboxes: body },
      { sprite: 'throw_01', ticks: THROW.whiffRecovery, hurtboxes: body },
    ],
    hit: {
      damage: THROW.damage, chip: 0, stun: 0, hitstun: 0, blockstun: 0, hitstop: 0, pushback: 0,
      level: 'mid', knockdown: true, meterGain: 0, strength: 'heavy',
    },
    cancels: [],
  };
}

const GROUP_BUTTONS: Record<'P' | 'K', Record<Strength, Button>> = {
  P: { light: 'LP', medium: 'MP', heavy: 'HP' },
  K: { light: 'LK', medium: 'MK', heavy: 'HK' },
};

function buildSpecialMove(spec: SpecialSpec, strength: Strength, s: number): MoveDef {
  const built = spec.build(strength);
  const frames: MoveFrame[] = built.frames.map((f) => {
    const hitbox = f.hitbox ? scaleBox(f.hitbox, s) : undefined;
    const body = stanceBoxes(f.body, s);
    const frame: MoveFrame = {
      sprite: f.sprite, ticks: f.ticks,
      hurtboxes: hitbox ? [...body, { x: hitbox.x, y: hitbox.y, w: Math.max(1, hitbox.w - 15), h: hitbox.h }] : body,
    };
    if (hitbox) frame.hitbox = hitbox;
    if (f.hitGroup !== undefined) frame.hitGroup = f.hitGroup;
    if (f.hit) frame.hit = f.hit.damage !== undefined ? { ...f.hit, chip: Math.trunc(f.hit.damage / 4) } : { ...f.hit };
    if (f.velocity) frame.velocity = { ...f.velocity };
    if (f.flags) frame.flags = [...f.flags];
    if (f.leap) frame.leap = { ...f.leap, height: Math.round(f.leap.height * s) };
    if (f.spawnProjectile) frame.spawnProjectile = true;
    return frame;
  });
  const move: MoveDef = {
    kind: spec.kind,
    name: spec.name,
    input: { stance: 'stand', motion: spec.motion, button: spec.kind === 'super' ? spec.group : GROUP_BUTTONS[spec.group][strength] },
    frames,
    hit: { ...built.hit, chip: Math.trunc(built.hit.damage / 4), meterGain: 0, strength },
    cancels: spec.kind === 'special' ? ['super'] : [],
  };
  if (built.landing !== undefined) move.landing = built.landing;
  if (built.projectile) {
    const p = built.projectile;
    move.projectile = { ...p, spawn: { x: Math.round(p.spawn.x * s), y: Math.round(p.spawn.y * s) }, hitbox: scaleBox(p.hitbox, s) };
  }
  return move;
}

export interface FighterOptions {
  /**
   * Hitboxes for this fighter's normals where the shared template doesn't fit their art
   * (e.g. shorter arms), keyed by move id such as 'stand-mp', authored for a medium fighter.
   */
  normalHitboxes?: Partial<Record<MoveId, Box>>;
}

export function buildFighter(base: FighterBase, specialSlots: string[] = [], specials: SpecialSpec[] = [], options: FighterOptions = {}): FighterDef {
  const s = SIZE_SCALE[base.size];
  const moves: Record<MoveId, MoveDef> = {};
  for (const stance of ['stand', 'crouch', 'air'] as const) {
    for (const button of BUTTONS) {
      const id = normalMoveId(stance, button);
      moves[id] = buildNormal(stance, button, s, options.normalHitboxes?.[id]);
    }
  }
  moves['throw-forward'] = buildThrow(false, s);
  moves['throw-back'] = buildThrow(true, s);
  for (const spec of specials) {
    if (spec.kind === 'super') moves['super'] = buildSpecialMove(spec, 'heavy', s);
    else for (const st of ['light', 'medium', 'heavy'] as const) moves[strengthMoveId(spec.id, st)] = buildSpecialMove(spec, st, s);
  }
  return {
    ...base,
    pushbox: scaleBox(PUSHBOX, s),
    airPushbox: scaleBox(AIR_PUSHBOX, s),
    standingHurtboxes: stanceBoxes('stand', s),
    crouchingHurtboxes: stanceBoxes('crouch', s),
    airHurtboxes: stanceBoxes('air', s),
    moves,
    specialSlots: [...specialSlots],
  };
}
