import { expect, test } from 'vitest';
import { fightPair, motion, raw, tickN } from '../helpers';

test('Ooze Shot throws a ball of ooze that hits from across the screen', () => {
  const c = fightPair('blackblood', 'mohawk-man', 300, 900);
  motion(c, 0, [2, 3, 6], 'HP');
  expect(c.fs[0].moveId).toBe('ooze-shot-heavy');
  tickN(c, 14);
  expect(c.projectiles).toHaveLength(1);
  const ev = tickN(c, 120);
  expect(ev).toContainEqual(expect.objectContaining({ type: 'hit', attacker: 0, damage: 100 }));
});

test('Ooze Slam moves him forward and must be blocked standing', () => {
  const slam = (guard: number) => {
    const c = fightPair('blackblood', 'mohawk-man', 700, 950);
    tickN(c, 1, raw(), raw(guard));
    for (const [i, d] of [2, 1, 4].entries()) tickN(c, 1, i === 2 ? raw(d, 'MP') : raw(d), raw(guard));
    expect(c.fs[0].moveId).toBe('ooze-slam-medium');
    return tickN(c, 40, raw(), raw(guard)).map((e) => e.type);
  };
  expect(slam(3)).toContain('hit');     // blocking low
  expect(slam(6)).toContain('block');   // blocking high
  expect(slam(6)).not.toContain('hit');
});

test('Ooze Uppercut beats a jump attack and knocks down', () => {
  const c = fightPair('blackblood', 'mohawk-man', 900, 1000);
  c.fs[1].y = 9000; c.fs[1].action = 'air';
  c.fs[1].arc = { t: 24, duration: 44, height: 220, startY: 0, vx: 0 };
  const ev = motion(c, 0, [6, 2, 3], 'LP').concat(tickN(c, 20));
  expect(c.fs[0].moveId).toBe('ooze-uppercut-light');
  expect(ev).toContainEqual(expect.objectContaining({ type: 'hit', attacker: 0 }));
  expect(ev).toContainEqual({ type: 'knockdown', player: 1 });
});

test('Ooze Eruption lands all four bursts up close and knocks down', () => {
  const c = fightPair('blackblood', 'mohawk-man', 900, 1000);
  c.fs[0].meter = 1000;
  const ev = motion(c, 0, [2, 3, 6, 2, 3, 6], 'LP').concat(tickN(c, 140));
  expect(ev).toContainEqual({ type: 'superFlash', player: 0, name: 'Ooze Eruption' });
  expect(ev.filter((e) => e.type === 'hit' && e.attacker === 0)).toHaveLength(4);
  expect(ev).toContainEqual({ type: 'knockdown', player: 1 });
});
