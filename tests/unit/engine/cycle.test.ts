import { expect, test } from 'vitest';
import { resetForRound } from '../../../src/engine/fighter';
import { validateFighter } from '../../../src/engine/validate';
import { getFighter } from '../../../src/fighters/index';
import { fightPair, motion, raw, tickN, type Ctx } from '../helpers';

const LEG = getFighter('legament')!;

/** P1 (Legament) does quarter-circle forward + a punch and returns the special that came out. */
function special(c: Ctx, button: 'LP' | 'MP' | 'HP' = 'MP'): string | null {
  tickN(c, 90);   // let any earlier move finish
  motion(c, 0, [2, 3, 6], button);
  return c.fs[0].moveId;
}

test('Legament is a valid fighter', () => expect(validateFighter(LEG)).toEqual([]));

test("Legament's special takes turns: Fire, Water, Electricity, Nature, then Fire again", () => {
  const c = fightPair('legament', 'mohawk-man', 300, 1500);
  expect([special(c), special(c), special(c), special(c), special(c)])
    .toEqual(['fire-chop-medium', 'water-wave-medium', 'bolt-strike-medium', 'vine-grasp-medium', 'fire-chop-medium']);
});

test('the button still picks the strength of whichever element comes next', () => {
  const c = fightPair('legament', 'mohawk-man', 300, 1500);
  expect([special(c, 'LP'), special(c, 'HP')]).toEqual(['fire-chop-light', 'water-wave-heavy']);
});

test('Easy mode specials take turns too, whatever the direction', () => {
  const c = fightPair('legament', 'mohawk-man', 300, 1500);
  c.easy = [true, false];
  const easy = (dir: number) => { tickN(c, 90); tickN(c, 1, raw(dir, 'SPECIAL')); return c.fs[0].moveId; };
  expect([easy(5), easy(2), easy(6)]).toEqual(['fire-chop-medium', 'water-wave-medium', 'bolt-strike-medium']);
});

test('the cycle starts again from Fire each round', () => {
  const c = fightPair('legament', 'mohawk-man', 300, 1500);
  special(c); special(c);
  expect(c.fs[0].cycleIndex).toBe(2);
  resetForRound(c.fs[0], LEG, 300 * 100, 1);
  expect(c.fs[0].cycleIndex).toBe(0);
});

test('fighters without a cycle are unaffected', () => {
  const c = fightPair('mohawk-man', 'legament', 300, 1500);
  const first = special(c);
  tickN(c, 200);   // his Karate Wave is a projectile: one on screen at a time
  expect([first, special(c)]).toEqual(['karate-wave-medium', 'karate-wave-medium']);
});

test("Legament's normals use hitboxes that match his shorter reach", () => {
  const mm = getFighter('mohawk-man')!.moves['stand-mp']!.frames[1]!.hitbox!;
  const leg = LEG.moves['stand-mp']!.frames[1]!.hitbox!;
  expect(leg.x + leg.w).toBeLessThan(mm.x + mm.w);
});
