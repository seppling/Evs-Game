import { expect, test } from 'vitest';
import { hitShake, ScreenShake, HIT_SHAKE } from '../../../src/render/impact';
import { fightPair } from '../helpers';

test('the fighter who was hit shakes during hitstop; the attacker and idle fighters do not', () => {
  const { fs } = fightPair();
  fs[1].action = 'hitstun'; fs[1].hitstop = 8;
  fs[0].action = 'attack'; fs[0].hitstop = 8;
  expect(Math.abs(hitShake(fs[1]))).toBe(HIT_SHAKE);
  fs[1].hitstop = 7;
  expect(hitShake(fs[1])).toBe(-HIT_SHAKE);
  expect(hitShake(fs[0])).toBe(0);
  fs[1].hitstop = 0;
  expect(hitShake(fs[1])).toBe(0);
});

test('heavy hits shake the screen and the shake fades; light hits do not', () => {
  const s = new ScreenShake();
  s.add([{ type: 'hit', attacker: 0, strength: 'light', x: 0, y: 0, damage: 30 }]);
  expect(s.offset(0)).toEqual({ x: 0, y: 0 });
  s.add([{ type: 'hit', attacker: 0, strength: 'heavy', x: 0, y: 0, damage: 100 }]);
  const first = Math.abs(s.offset(0).x);
  expect(first).toBeGreaterThan(0);
  for (let i = 0; i < 5; i++) s.tick();
  expect(Math.abs(s.offset(0).x)).toBeLessThan(first);
  for (let i = 0; i < 10; i++) s.tick();
  expect(s.offset(0)).toEqual({ x: 0, y: 0 });
});

test('a KO shakes harder than a heavy hit already shaking', () => {
  const s = new ScreenShake();
  s.add([{ type: 'hit', attacker: 0, strength: 'heavy', x: 0, y: 0, damage: 100 }]);
  const heavy = Math.abs(s.offset(0).x);
  s.add([{ type: 'ko', player: 1 }]);
  expect(Math.abs(s.offset(0).x)).toBeGreaterThan(heavy);
});
