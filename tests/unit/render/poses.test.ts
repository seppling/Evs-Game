import { expect, test } from 'vitest';
import { createFighter, moveTotalTicks } from '../../../src/engine/fighter';
import type { Action, FighterDef, FighterState } from '../../../src/engine/types';
import { getFighter } from '../../../src/fighters/index';
import { artTable } from '../../../src/render/art/index';
import { EMPTY_ART_TABLE, poseFrame, resolveFrame, type ArtTable } from '../../../src/render/poses';
import blackbloodManifest from '../../../public/assets/fighters/blackblood/frames.json';
import legamentManifest from '../../../public/assets/fighters/legament/frames.json';
import mohawkManifest from '../../../public/assets/fighters/mohawk-man/frames.json';
import { setAttack } from '../helpers';

const MM = getFighter('mohawk-man')!;
const MM_ART = artTable('mohawk-man');

/** The fighters with sprite art, and the frames their art has. */
const WITH_ART: { def: FighterDef; table: ArtTable; frames: Set<string> }[] = [
  { def: MM, table: MM_ART, frames: new Set(Object.keys(mohawkManifest.frames)) },
  { def: getFighter('legament')!, table: artTable('legament'), frames: new Set(Object.keys(legamentManifest.frames)) },
  { def: getFighter('blackblood')!, table: artTable('blackblood'), frames: new Set(Object.keys(blackbloodManifest.frames)) },
];
/** Drawn as itself or through a stand-in, never by the generic first-frame fallback (which would hide a typo). */
const drawable = (frames: Set<string>, table: ArtTable, n: string) => frames.has(n) || frames.has(table.standIns[n] ?? '');

const ACTIONS: Action[] = ['intro', 'idle', 'walkForward', 'walkBack', 'crouch', 'guard', 'prejump', 'air', 'hitstun', 'blockstun',
  'knockdown', 'down', 'getup', 'airReset', 'win', 'lose', 'landing', 'throwing', 'thrown', 'dizzy'];

function fighter(over: Partial<FighterState>, def: FighterDef = MM): FighterState {
  return { ...createFighter(def, 100_000, 1), ...over };
}

for (const { def, table, frames } of WITH_ART) {
  test(`every action, at every tick, poses ${def.name} with art he has`, () => {
    for (const action of ACTIONS) {
      for (const crouching of [false, true]) {
        for (const jumpDir of [-1, 0, 1] as const) {
          for (let t = 0; t < 200; t++) {
            const f = fighter({ action, actionTick: t, crouching, jumpDir, stunTicks: 10,
              arc: action === 'air' || action === 'knockdown' ? { t: t % 40, duration: 40, height: 100, startY: 0, vx: 0 } : null }, def);
            const name = poseFrame(f, def, table);
            expect(drawable(frames, table, name), `${action} t${t} crouching=${crouching} -> ${name}`).toBe(true);
          }
        }
      }
    }
  });

  test(`every ${def.name} move, at every tick, poses him with art he has`, () => {
    for (const [id, move] of Object.entries(def.moves)) {
      for (let t = 0; t < moveTotalTicks(move); t++) {
        const f = fighter({}, def);
        setAttack(f, id, t);
        const name = poseFrame(f, def, table);
        expect(drawable(frames, table, name), `${id} t${t} -> ${name}`).toBe(true);
      }
    }
  });

  test(`${def.name}'s art table names only frames that exist`, () => {
    const named = [...Object.values(table.moves).flat(2), ...Object.values(table.standIns)];
    expect(named.filter((n) => !frames.has(n))).toEqual([]);
    // Each move animation lists one entry per frame of a move that uses it.
    for (const [anim, list] of Object.entries(table.moves)) {
      const moves = Object.values(def.moves).filter((m) => m.frames[0]!.sprite.replace(/_\d+$/, '') === anim);
      expect(moves.length, anim).toBeGreaterThan(0);
      for (const m of moves) expect(list.length, anim).toBe(m.frames.length);
    }
  });
}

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

test('a walk loop from the art table plays all its frames, and backwards when walking back', () => {
  const def = getFighter('blackblood')!, table = artTable('blackblood');
  const walk = (action: Action) => [0, 8, 16, 24, 32, 40, 48].map((t) => poseFrame(fighter({ action, actionTick: t }, def), def, table));
  expect(walk('walkForward')).toEqual(['walk_01', 'walk_02', 'walk_03', 'walk_04', 'walk_05', 'walk_06', 'walk_01']);
  expect(walk('walkBack')).toEqual(['walk_06', 'walk_05', 'walk_04', 'walk_03', 'walk_02', 'walk_01', 'walk_06']);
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
