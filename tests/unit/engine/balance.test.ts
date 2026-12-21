import { expect, test } from 'vitest';
import { THROW } from '../../../src/engine/constants';
import { isActionable } from '../../../src/engine/fighter';
import { FIGHTERS } from '../../../src/fighters/index';
import type { InputButton } from '../../../src/input/types';
import { fightPair, raw, tickN } from '../helpers';

/** The attacker's frame advantage after one normal connects: how many ticks sooner the attacker is free (negative: later). */
function advantage(button: InputButton, crouch: boolean, block: boolean): number {
  const c = fightPair('mohawk-man', 'mohawk-man', 900, 1050);
  const me = raw(crouch ? 2 : 5);
  const guard = block ? raw(crouch ? 3 : 6) : raw();
  tickN(c, 2, me, guard);
  let connected = false;
  for (let t = 0; t < 30 && !connected; t++) {
    connected = tickN(c, 1, t === 0 ? raw(crouch ? 2 : 5, button) : me, guard).some((e) => e.type === 'hit' || e.type === 'block');
  }
  expect(connected).toBe(true);
  let a = -1, d = -1;
  for (let t = 1; t < 120 && (a < 0 || d < 0); t++) {
    tickN(c, 1, me, guard);
    if (a < 0 && isActionable(c.fs[0])) a = t;
    if (d < 0 && isActionable(c.fs[1])) d = t;
  }
  return d - a;
}

test('ground normals leave the attacker a little ahead on hit and behind on block', () => {
  // On block every normal is minus, so after blocking an attack it is the defender's turn.
  const table = (crouch: boolean) => (['LP', 'MP', 'HP', 'LK', 'MK'] as const).map((b) => [b, advantage(b, crouch, false), advantage(b, crouch, true)]);
  expect(table(false)).toEqual([['LP', 2, -2], ['MP', 2, -3], ['HP', 1, -6], ['LK', 2, -2], ['MK', 2, -3]]);
  expect(table(true).filter(([b]) => b !== 'HP')).toEqual([['LP', 2, -2], ['MP', 2, -3], ['LK', 2, -2], ['MK', 2, -3]]);
});

test('a defender in blockstun keeps blocking after letting go of back', () => {
  const c = fightPair('mohawk-man', 'mohawk-man', 900, 1050);
  tickN(c, 2);
  let ev = tickN(c, 1, raw(5, 'LP'), raw(6));
  for (let t = 0; t < 10 && !ev.some((e) => e.type === 'block'); t++) ev = tickN(c, 1, raw(), raw(6));
  expect(ev).toContainEqual(expect.objectContaining({ type: 'block', attacker: 0 }));
  // The attacker chains another jab while the defender, still in blockstun, lets go and presses a button.
  const later = [];
  for (let t = 0; t < 12; t++) later.push(...tickN(c, 1, t % 2 === 0 ? raw(5, 'LP') : raw(), t % 2 === 0 ? raw(5, 'LP') : raw()));
  expect(later.filter((e) => e.type === 'hit' && e.attacker === 0)).toEqual([]);
});

test('walking into any opponent puts them in throw range', () => {
  const defs = Object.values(FIGHTERS);
  for (const a of defs) {
    for (const d of defs) {
      const touching = a.pushbox.x + a.pushbox.w - d.pushbox.x;   // centre distance when the push boxes meet
      expect(touching, `${a.id} vs ${d.id}`).toBeLessThanOrEqual(THROW.range - 15);
    }
  }
});
