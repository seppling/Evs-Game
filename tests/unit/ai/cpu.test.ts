import { expect, test } from 'vitest';
import { comboSteps, Cpu, kitOf, LEVELS, motionSteps, reach, stepInput, type CpuLevel, type Step } from '../../../src/ai/cpu';
import { Rng } from '../../../src/ai/rng';
import { createMatch } from '../../../src/engine/match';
import { step } from '../../../src/engine/step';
import { tickWorld } from '../../../src/engine/tick';
import type { Defs, MatchState } from '../../../src/engine/types';
import { getFighter } from '../../../src/fighters/index';
import { NEUTRAL, type RawInput } from '../../../src/input/types';
import { DEFS, fightPair, raw, type Ctx } from '../helpers';

/** Plays facing-relative steps for P1 (P2 neutral), one tick at a time. */
function play(ctx: Ctx, steps: Step[], after = 0): void {
  for (const st of steps) {
    for (let t = 0; t < st.ticks; t++) tickWorld(ctx, [stepInput(st.dir, st.buttons, ctx.fs[0].facing), raw()], ctx.defs, true, []);
  }
  for (let t = 0; t < after; t++) tickWorld(ctx, [raw(), raw()], ctx.defs, true, []);
}

function runMatch(defs: Defs, levels: [CpuLevel, CpuLevel], seed: number, maxTicks = 60 * 60 * 6): { state: MatchState; ticks: number; hits: number } {
  let s = createMatch(defs);
  const cpus = [new Cpu(0, levels[0], seed), new Cpu(1, levels[1], seed + 1000)];
  let ticks = 0, hits = 0;
  while (s.phase !== 'matchEnd' && ticks < maxTicks) {
    const r = step(s, [cpus[0]!.next(s, defs), cpus[1]!.next(s, defs)], defs);
    hits += r.events.filter((e) => e.type === 'hit').length;
    s = r.state;
    ticks++;
  }
  return { state: s, ticks, hits };
}

test('Rng is repeatable from its seed and stays in range', () => {
  const a = new Rng(42), b = new Rng(42);
  const xs = Array.from({ length: 50 }, () => a.next());
  expect(xs).toEqual(Array.from({ length: 50 }, () => b.next()));
  expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  const r = new Rng(1);
  for (let i = 0; i < 100; i++) expect(r.int(3, 5)).toBeGreaterThanOrEqual(3);
});

test('Rng.weighted never picks a zero-weight option', () => {
  const r = new Rng(7);
  for (let i = 0; i < 200; i++) expect(r.weighted([[0, 'no'], [1, 'yes'], [-2, 'never']])).toBe('yes');
  expect(r.weighted([[0, 'no']])).toBeUndefined();
});

test('stepInput turns facing-relative directions into world directions', () => {
  expect(stepInput(6, undefined, 1)).toMatchObject({ x: 1, y: 0 });
  expect(stepInput(6, undefined, -1)).toMatchObject({ x: -1, y: 0 });
  expect(stepInput(1, undefined, -1)).toMatchObject({ x: 1, y: -1 });
  expect(stepInput(9, undefined, 1)).toMatchObject({ x: 1, y: 1 });
  expect(Object.is(stepInput(2, undefined, -1).x, -0)).toBe(false);
});

test('the CPU\'s quarter-circle input throws a Karate Wave, facing either way', () => {
  for (const [p1x, p2x] of [[810, 1110], [1110, 810]] as const) {
    const ctx = fightPair('mohawk-man', 'spin-kicker', p1x, p2x);
    play(ctx, motionSteps('qcf', 'HP'), 20);
    expect(ctx.projectiles.length).toBe(1);
  }
});

test('the CPU\'s dragon-punch input does a Rising Chop', () => {
  const ctx = fightPair('mohawk-man', 'spin-kicker');
  play(ctx, motionSteps('dp', 'MP'));
  expect(ctx.fs[0].moveId).toBe('rising-chop-medium');
});

test('REVIEW FOCUS: the combo cancels the crouching kick into the special when the kick hits', () => {
  const ctx = fightPair('spin-kicker', 'mohawk-man', 900, 990);
  const seen = new Set<string>();
  for (const st of comboSteps('qcf', 'MK')) {
    for (let t = 0; t < st.ticks; t++) {
      tickWorld(ctx, [stepInput(st.dir, st.buttons, 1), raw()], ctx.defs, true, []);
      if (ctx.fs[0].moveId) seen.add(ctx.fs[0].moveId);
    }
  }
  for (let t = 0; t < 10; t++) {
    tickWorld(ctx, [raw(), raw()], ctx.defs, true, []);
    if (ctx.fs[0].moveId) seen.add(ctx.fs[0].moveId);
  }
  expect(seen).toContain('crouch-mk');
  expect(seen).toContain('tornado-kick-medium');
});

test('the kit is read from the move list', () => {
  const mohawk = kitOf(getFighter('mohawk-man')!), spin = kitOf(getFighter('spin-kicker')!);
  expect(mohawk.fireballs.map((s) => s.id).sort()).toEqual(['karate-wave-heavy', 'karate-wave-light', 'karate-wave-medium']);
  expect(mohawk.antiAirs.some((s) => s.id.startsWith('rising-chop'))).toBe(true);
  expect(mohawk.superMove?.button).toBe('HP');
  expect(spin.fireballs).toEqual([]);
  expect(spin.passThrough.some((s) => s.id.startsWith('cartwheel'))).toBe(true);
  expect(spin.superMove?.button).toBe('HK');
  expect(reach(getFighter('mohawk-man')!.moves['stand-hk'])).toBeGreaterThan(reach(getFighter('mohawk-man')!.moves['stand-lp']));
});

test('the CPU does nothing before FIGHT', () => {
  const s = createMatch(DEFS);
  const cpu = new Cpu(1, 'hard', 3);
  for (let i = 0; i < 30; i++) expect(cpu.next(s, DEFS)).toEqual(NEUTRAL);
});

test('a dizzy CPU mashes', () => {
  const s = createMatch(DEFS);
  s.phase = 'fight';
  s.fighters[1].action = 'dizzy';
  const cpu = new Cpu(1, 'medium', 3);
  const outs: RawInput[] = [];
  for (let i = 0; i < 20; i++) { s.tick++; outs.push(cpu.next(s, DEFS)); }
  expect(new Set(outs.map((o) => `${o.x}:${o.buttons}`)).size).toBeGreaterThan(1);
});

/** Tick at which a CPU that only waits in neutral and blocks everything it sees first holds down-back against P1's heavy kick. */
function firstBlockAgainstHeavyKick(delay: number): number {
  let s = createMatch(DEFS);
  s.phase = 'fight';
  for (const f of s.fighters) f.action = 'idle';
  s.fighters[0].x = 900 * 100;
  s.fighters[1].x = 1000 * 100;
  const cpu = new Cpu(1, 'medium', 5, { delay, block: 1, hesitate: 1 });
  for (let t = 0; t < 60; t++) {
    const p2 = cpu.next(s, DEFS);
    if (p2.y === -1 && p2.x === 1) return t;
    s = step(s, [t === 0 ? raw(5, 'HK') : raw(), p2], DEFS).state;
  }
  return -1;
}

test('REVIEW FOCUS: the CPU sees attacks late, by its level\'s delay', () => {
  // Hard sees the kick 8 ticks late, while it is still coming, and blocks.
  const hard = firstBlockAgainstHeavyKick(LEVELS.hard.delay);
  expect(hard).toBeGreaterThan(LEVELS.hard.delay);
  expect(hard).toBeLessThanOrEqual(LEVELS.hard.delay + 3);
  // Easy sees it 25 ticks late, after it is over: too late to block.
  expect(firstBlockAgainstHeavyKick(LEVELS.easy.delay)).toBe(-1);
  expect(LEVELS.easy.delay).toBeGreaterThan(LEVELS.medium.delay);
  expect(LEVELS.medium.delay).toBeGreaterThan(LEVELS.hard.delay);
});

test('REVIEW FOCUS: a CPU-vs-CPU match plays to the end, with hits, and the same seed replays exactly', () => {
  const a = runMatch(DEFS, ['medium', 'medium'], 11);
  expect(a.state.phase).toBe('matchEnd');
  expect(a.hits).toBeGreaterThan(10);
  const b = runMatch(DEFS, ['medium', 'medium'], 11);
  expect(b.ticks).toBe(a.ticks);
  expect(b.state.fighters.map((f) => f.health)).toEqual(a.state.fighters.map((f) => f.health));
});

test('Hard beats Easy most of the time', () => {
  let hardWins = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const r = runMatch([getFighter('spin-kicker')!, getFighter('spin-kicker')!], ['easy', 'hard'], seed);
    if (r.state.matchWinner === 1) hardWins++;
  }
  expect(hardWins).toBeGreaterThanOrEqual(3);
});
