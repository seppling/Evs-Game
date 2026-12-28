import { expect, test } from 'vitest';
import { CAMERA_WIDTH, STAGE_WIDTH } from '../../../src/engine/constants';
import { neonOff, patronFrame, trackPosition, type StageData } from '../../../src/render/stage';
import raw from '../../../public/assets/stages/diner-street/stage.json';

const stage = raw as unknown as StageData;

test('the street covers the whole stage, with a margin for screen shakes', () => {
  const { at, size } = stage.street;
  expect(at[0]).toBeLessThanOrEqual(-12);
  expect(at[1]).toBeLessThanOrEqual(-6);
  expect(at[0] + size[0]).toBeGreaterThanOrEqual(STAGE_WIDTH + 12);
  expect(at[1] + size[1]).toBeGreaterThanOrEqual(720 + 6);
  expect(STAGE_WIDTH).toBeGreaterThan(CAMERA_WIDTH);
});

test('diners go through every frame one step at a time, with no jump when they loop', () => {
  const n = stage.patrons.frames;
  const seen = new Set<number>();
  for (let t = 0; t < 1000; t++) {
    const a = patronFrame(t, n, 1), b = patronFrame(t + 1, n, 1);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(n);
    expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
    seen.add(a);
  }
  expect(seen.size).toBe(n);
});

test('neon signs are on nearly all the time and never all off together for long', () => {
  let off = 0, allOff = 0;
  for (let t = 0; t < 36_000; t++) {
    const signs = [0, 1, 2].map((i) => neonOff(t, i));
    off += signs.filter(Boolean).length;
    if (signs.every(Boolean)) allOff++;
  }
  expect(off).toBeGreaterThan(0);
  expect(off / (3 * 36_000)).toBeLessThan(0.05);
  expect(allOff).toBeLessThan(60);
});

test('train cars look shorter the farther away they are', () => {
  const [far, near] = stage.train.heights;
  expect(trackPosition(near, [far, near])).toBe(0);
  const span = (h: number) => trackPosition(h - 5, [far, near]) - trackPosition(h, [far, near]);
  expect(span(far + 5)).toBeGreaterThan(span(near));   // the same few pixels hold more of the train far away
});
