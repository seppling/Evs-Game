import { expect, test } from 'vitest';
import { specialEdges } from '../../../src/app/title';
import { btn } from '../../../src/input/types';
import { advanceClock, TICK_MS } from '../../../src/app/clock';
import { parseSetup } from '../../../src/app/setup';

test('advanceClock: one tick per 16.7 ms, remainder carried', () => {
  expect(advanceClock(0, 16.7).ticks).toBe(1);
  expect(advanceClock(0, 8)).toEqual({ ticks: 0, accMs: 8 });
});
test('advanceClock: at most 4 ticks per frame, leftover under one tick', () => {
  const r = advanceClock(0, 100); expect(r.ticks).toBe(4); expect(r.accMs).toBeLessThan(TICK_MS);
});
test('advanceClock: a 60 Hz screen gets exactly one tick every frame, even when frame times wobble', () => {
  for (const [hz, wobble] of [[60, 0.05], [60, 0.6], [59.94, 0.6]] as const) {
    let acc = 0, prev = 0, seed = 7;
    const counts = [0, 0, 0];
    for (let i = 1; i <= 3000; i++) {
      seed = (seed * 16807) % 2147483647;
      const now = (i * 1000) / hz + ((seed / 2147483647) - 0.5) * 2 * wobble;
      const r = advanceClock(acc, now - prev);
      acc = r.accMs; prev = now; counts[r.ticks]!++;
    }
    expect(counts, `${hz} Hz ±${wobble} ms`).toEqual([0, 3000, 0]);
  }
});
test('advanceClock: a 120 Hz screen alternates 0 and 1 ticks; a dropped frame catches up', () => {
  let acc = 0;
  const ticks = [];
  for (let i = 0; i < 6; i++) { const r = advanceClock(acc, 1000 / 120); acc = r.accMs; ticks.push(r.ticks); }
  expect(ticks).toEqual([0, 1, 0, 1, 0, 1]);
  expect(advanceClock(0, 33.6).ticks).toBe(2);
});
test('REVIEW FOCUS: a long sleep never runs a burst of ticks', () => {
  expect(advanceClock(0, 60000).ticks).toBe(4);
  expect(advanceClock(0, -5)).toEqual({ ticks: 0, accMs: 0 });
});
test('parseSetup: defaults, valid values, and bad values fall back', () => {
  expect(parseSetup('')).toEqual({ p1: 'mohawk-man', p2: 'legament', stage: 'diner-street', config: { roundsToWin: 2, roundSeconds: 99, easy: [false, false], easyDamage: true } });
  expect(parseSetup('?p1=spin-kicker&p2=mohawk-man&time=30&rounds=3')).toEqual({ p1: 'spin-kicker', p2: 'mohawk-man', stage: 'diner-street', config: { roundsToWin: 3, roundSeconds: 30, easy: [false, false], easyDamage: true } });
  expect(parseSetup('?time=none').config.roundSeconds).toBeNull();
  expect(parseSetup('?p1=nobody&time=abc&rounds=9')).toEqual(parseSetup(''));
  expect(parseSetup('?time=0').config.roundSeconds).toBe(99);
  expect(parseSetup('?stage=none').stage).toBeNull();
  expect(parseSetup('?stage=nowhere').stage).toBe('diner-street');
  expect(parseSetup('?time=12.5&rounds=1.5')).toEqual(parseSetup(''));
});

test('parseSetup easy', () => {
  expect(parseSetup('?easy=1').config.easy).toEqual([true, false]);
  expect(parseSetup('?easy=2').config.easy).toEqual([false, true]);
  expect(parseSetup('?easy=12').config.easy).toEqual([true, true]);
  expect(parseSetup('?easy=x').config.easy).toEqual([false, false]);
});
test('specialEdges sees a new Special press per player', () => {
  const r = (b: number) => ({ x: 0 as const, y: 0 as const, buttons: b, start: false });
  expect(specialEdges([0, btn('SPECIAL')], [r(btn('SPECIAL')), r(btn('SPECIAL'))])).toEqual([true, false]);
  expect(specialEdges([0, 0], [r(btn('LP')), r(0)])).toEqual([false, false]);
});
