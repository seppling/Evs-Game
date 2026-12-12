import { expect, test } from 'vitest';
import { Cpu, type CpuLevel } from '../../../src/ai/cpu';
import { createFighter } from '../../../src/engine/fighter';
import { createMatch } from '../../../src/engine/match';
import { step } from '../../../src/engine/step';
import type { Action, Defs, FighterState } from '../../../src/engine/types';
import { normalMoveId } from '../../../src/engine/moves';
import { getFighter } from '../../../src/fighters/index';
import { animFrame } from '../../../src/render/animation';
import { ART } from '../../../src/render/art';
import { ATLAS_SIZE, FRAMES } from '../../../src/render/art/mohawk-man-atlas';
import { MOHAWK_MAN_ART } from '../../../src/render/art/mohawk-man';
import { accentWeight, recolorAccents } from '../../../src/render/sprites';
import { setAttack } from '../helpers';

const MM = getFighter('mohawk-man')!;
const art = MOHAWK_MAN_ART;

function fighter(action: Action, tick = 0, extra: Partial<FighterState> = {}): FighterState {
  return { ...createFighter(MM, 100000, 1), action, actionTick: tick, ...extra };
}

test('the atlas frames fit inside the atlas and keep their anchor near the body', () => {
  const [aw, ah] = ATLAS_SIZE;
  for (const [name, [x, y, w, h, ax, ay]] of Object.entries(FRAMES)) {
    expect(x + w, name).toBeLessThanOrEqual(aw);
    expect(y + h, name).toBeLessThanOrEqual(ah);
    expect(ax, name).toBeGreaterThanOrEqual(0);
    expect(ax, name).toBeLessThanOrEqual(w);
    expect(ay, name).toBeGreaterThan(h * 0.5);
    expect(ay, name).toBeLessThanOrEqual(h + 1);
  }
});

test('every frame named in the move table is in the atlas', () => {
  for (const [base, phases] of Object.entries(art.moves)) {
    for (const frames of phases) for (const f of frames) expect(FRAMES[f], `${base}: ${f}`).toBeDefined();
  }
});

test('every Mohawk Man move has art for each of its frames', () => {
  for (const [id, move] of Object.entries(MM.moves)) {
    const base = move.frames[0]!.sprite.replace(/_\d+$/, '');
    expect(art.moves[base], id).toBeDefined();
    expect(art.moves[base]!.length, id).toBe(move.frames.length);
  }
});

test('every tick of every move shows a frame from the atlas, ending on the extended pose while the hitbox is out', () => {
  for (const [id, move] of Object.entries(MM.moves)) {
    let start = 0;
    for (const fr of move.frames) {
      for (let t = start; t < start + fr.ticks; t++) {
        const f = fighter('attack');
        setAttack(f, id, t);
        expect(FRAMES[animFrame(f, MM, art)], `${id} @${t}`).toBeDefined();
      }
      start += fr.ticks;
    }
  }
  const jab = fighter('attack');
  const jabId = normalMoveId('stand', 'LP');
  setAttack(jab, jabId, 4);
  expect(MM.moves[jabId]!.frames[1]!.hitbox).toBeDefined();
  expect(animFrame(jab, MM, art)).toBe('stand-light-punch_04');
});

test('actions pick their poses', () => {
  expect(animFrame(fighter('idle', 0), MM, art)).toBe('idle_01');
  expect(animFrame(fighter('idle', 12), MM, art)).toBe('idle_02');
  expect(animFrame(fighter('idle', 36), MM, art)).toBe('idle_02');
  expect(animFrame(fighter('walkForward', 8), MM, art)).toBe('walk_02');
  expect(animFrame(fighter('walkBack', 0), MM, art)).toBe('walk_04');
  expect(animFrame(fighter('crouch', 0), MM, art)).toBe('crouch_01');
  expect(animFrame(fighter('crouch', 10), MM, art)).toBe('crouch_02');
  expect(animFrame(fighter('guard', 0), MM, art)).toBe('block-stand_02');
  expect(animFrame(fighter('guard', 0, { crouching: true }), MM, art)).toBe('crouch_02');
  expect(animFrame(fighter('down', 5), MM, art)).toBe('knockdown_03');
  expect(animFrame(fighter('dizzy', 25), MM, art)).toBe('dizzy_03');
  expect(animFrame(fighter('lose'), MM, art)).toBe('lose_01');
  expect(animFrame(fighter('win', 100), MM, art)).toBe('win_03');
});

test('hit poses follow the strength of the hit taken', () => {
  const stunned = fighter('hitstun', 0, { stunTicks: 20 });
  expect(animFrame(stunned, MM, art, 'light')).toBe('hit-light_01');
  expect(animFrame(stunned, MM, art, 'heavy')).toBe('hit-heavy_01');
  expect(animFrame({ ...stunned, actionTick: 19, stunTicks: 1 }, MM, art, 'light')).toBe('hit-light_02');
  expect(animFrame({ ...stunned, crouching: true }, MM, art, 'light')).toBe('crouch_01');
});

test('jumps go from take-off to the tuck to the fall, and forward jumps flip', () => {
  const arc = { t: 0, duration: 44, height: 220, startY: 0, vx: 0 };
  const up = fighter('air', 0, { arc: { ...arc, t: 2 }, y: 100 });
  expect(animFrame(up, MM, art)).toBe('jump_01');
  expect(animFrame({ ...up, arc: { ...arc, t: 20 } }, MM, art)).toBe('jump_02');
  expect(animFrame({ ...up, arc: { ...arc, t: 40 } }, MM, art)).toBe('jump_03');
  expect(animFrame({ ...up, jumpDir: 1, arc: { ...arc, t: 15 } }, MM, art)).toBe('jump-flip_01');
});

/** Whole CPU matches, Mohawk Man against himself: every frame drawn must be in the atlas. */
test('a full match only ever asks for frames the atlas has', () => {
  const defs: Defs = [MM, MM];
  const seen = new Set<string>();
  for (const [levels, seed] of [[['hard', 'hard'], 3], [['medium', 'easy'], 11]] as [[CpuLevel, CpuLevel], number][]) {
    let s = createMatch(defs);
    const cpus = [new Cpu(0, levels[0], seed), new Cpu(1, levels[1], seed + 1)];
    for (let t = 0; t < 60 * 60 * 3 && s.phase !== 'matchEnd'; t++) {
      s = step(s, [cpus[0]!.next(s, defs), cpus[1]!.next(s, defs)], defs).state;
      for (const f of s.fighters) {
        const name = animFrame(f, MM, art, 'medium');
        expect(FRAMES[name], `${f.action}${f.moveId ? `:${f.moveId}` : ''} t${f.actionTick}`).toBeDefined();
        seen.add(name);
      }
    }
  }
  // Sanity: the matches went through plenty of different poses.
  expect(seen.size).toBeGreaterThan(30);
});

test('only fighters with drawn art are listed', () => {
  expect(Object.keys(ART)).toEqual(['mohawk-man']);
});

test('second-player colours turn the red hair and wraps blue and leave skin alone', () => {
  expect(accentWeight(220, 8)).toBe(1); // hair
  expect(accentWeight(240, 190)).toBe(0); // skin
  expect(accentWeight(200, 90)).toBe(0); // deep skin shading
  expect(accentWeight(245, 245)).toBe(0); // gi
  expect(accentWeight(60, 5)).toBe(0); // dark outline
  const px = new Uint8ClampedArray([220, 8, 30, 255, 240, 190, 140, 255, 220, 8, 30, 0]);
  recolorAccents(px);
  expect([...px]).toEqual([30, 8, 220, 255, 240, 190, 140, 255, 220, 8, 30, 0]);
});
