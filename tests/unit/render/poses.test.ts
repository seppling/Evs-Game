import { expect, test } from 'vitest';
import { createFighter, moveTotalTicks } from '../../../src/engine/fighter';
import type { Action, FighterState } from '../../../src/engine/types';
import { getFighter } from '../../../src/fighters/index';
import { artTable } from '../../../src/render/art/index';
import { EMPTY_ART_TABLE, poseFrame, resolveFrame } from '../../../src/render/poses';
import manifest from '../../../public/assets/fighters/mohawk-man/frames.json';
import { setAttack } from '../helpers';

const MM = getFighter('mohawk-man')!;
const MM_ART = artTable('mohawk-man');
const MM_FRAMES = new Set(Object.keys(manifest.frames));
const has = (n: string) => MM_FRAMES.has(n);
/** Drawn as itself or through a stand-in, never by the generic first-frame fallback (which would hide a typo). */
const drawable = (n: string) => has(n) || has(MM_ART.standIns[n] ?? '');

const ACTIONS: Action[] = ['intro', 'idle', 'walkForward', 'walkBack', 'crouch', 'guard', 'prejump', 'air', 'hitstun', 'blockstun',
  'knockdown', 'down', 'getup', 'airReset', 'win', 'lose', 'landing', 'throwing', 'thrown', 'dizzy'];

function fighter(over: Partial<FighterState>): FighterState {
  return { ...createFighter(MM, 100_000, 1), ...over };
}

test('every action, at every tick, poses Mohawk Man with art he has', () => {
  for (const action of ACTIONS) {
    for (const crouching of [false, true]) {
      for (const jumpDir of [-1, 0, 1] as const) {
        for (let t = 0; t < 200; t++) {
          const f = fighter({ action, actionTick: t, crouching, jumpDir, stunTicks: 10,
            arc: action === 'air' || action === 'knockdown' ? { t: t % 40, duration: 40, height: 100, startY: 0, vx: 0 } : null });
          const name = poseFrame(f, MM, MM_ART);
          expect(drawable(name), `${action} t${t} crouching=${crouching} -> ${name}`).toBe(true);
        }
      }
    }
  }
});

test('every Mohawk Man move, at every tick, poses him with art he has', () => {
  for (const [id, move] of Object.entries(MM.moves)) {
    for (let t = 0; t < moveTotalTicks(move); t++) {
      const f = fighter({});
      setAttack(f, id, t);
      const name = poseFrame(f, MM, MM_ART);
      expect(drawable(name), `${id} t${t} -> ${name}`).toBe(true);
    }
  }
});

test("Mohawk Man's art table names only frames that exist", () => {
  const named = [...Object.values(MM_ART.moves).flat(2), ...Object.values(MM_ART.standIns)];
  expect(named.filter((n) => !has(n))).toEqual([]);
  // Each move animation lists one entry per frame of a move that uses it.
  for (const [anim, frames] of Object.entries(MM_ART.moves)) {
    const moves = Object.values(MM.moves).filter((m) => m.frames[0]!.sprite.replace(/_\d+$/, '') === anim);
    expect(moves.length, anim).toBeGreaterThan(0);
    for (const m of moves) expect(frames.length, anim).toBe(m.frames.length);
  }
});

test('move animations play evenly across each data frame', () => {
  const f = fighter({});
  // Stand light punch: startup 4 ticks shows _02 then _03, active shows _04.
  const at = (t: number) => { setAttack(f, 'stand-lp', t); return poseFrame(f, MM, MM_ART); };
  expect([0, 1, 2, 3, 4, 5].map(at)).toEqual(['stand-light-punch_02', 'stand-light-punch_02', 'stand-light-punch_03',
    'stand-light-punch_03', 'stand-light-punch_04', 'stand-light-punch_04']);
});

test('without an art table a move shows its own frame sprites', () => {
  const f = fighter({});
  setAttack(f, 'stand-hk', 0);
  expect(poseFrame(f, MM, EMPTY_ART_TABLE)).toBe('stand-heavy-kick_01');
});

test('looping and timed poses', () => {
  expect([0, 10, 20, 30, 40].map((t) => poseFrame(fighter({ action: 'idle', actionTick: t }), MM, MM_ART)))
    .toEqual(['idle_01', 'idle_02', 'idle_03', 'idle_02', 'idle_01']);
  expect(poseFrame(fighter({ action: 'walkBack', actionTick: 0 }), MM, MM_ART)).toBe('walk_04');
  expect(poseFrame(fighter({ action: 'hitstun', actionTick: 0, stunTicks: 25 }), MM, MM_ART)).toBe('hit-heavy_01');
  expect(poseFrame(fighter({ action: 'hitstun', actionTick: 0, stunTicks: 12 }), MM, MM_ART)).toBe('hit-light_01');
  const air = (t: number, jumpDir: -1 | 0 | 1) =>
    poseFrame(fighter({ action: 'air', jumpDir, arc: { t, duration: 40, height: 100, startY: 0, vx: 0 } }), MM, MM_ART);
  expect([air(0, 0), air(20, 0), air(39, 0)]).toEqual(['jump_01', 'jump_02', 'jump_03']);
  expect(air(20, 1)).toMatch(/^jump-flip_0[12]$/);
});

test('resolveFrame: itself, then a stand-in chain, then the first frame, else null', () => {
  const table = { moves: {}, standIns: { 'a_02': 'b_01', 'b_01': 'c_01' } };
  const have = (...names: string[]) => (n: string) => names.includes(n);
  expect(resolveFrame('a_02', have('a_02', 'c_01'), table)).toBe('a_02');
  expect(resolveFrame('a_02', have('c_01'), table)).toBe('c_01');
  expect(resolveFrame('a_03', have('a_01'), table)).toBe('a_01');
  expect(resolveFrame('a_03', have(), table)).toBeNull();
});

test('a fighter without art has an empty table, so it keeps the placeholder', () => {
  expect(artTable('spin-kicker')).toBe(EMPTY_ART_TABLE);
  expect(artTable('__proto__')).toBe(EMPTY_ART_TABLE);
});
