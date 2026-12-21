import type { Box } from '../engine/types';
import { buildFighter, type SpecialFrameSpec, type SpecialSpec } from './defaults';
import { pick } from './pick';

// Hitboxes follow his art (public/assets/fighters/legament), measured from the body in
// medium-fighter units: each element reaches as far as its fire, water, lightning or vines.
const FIRE_ARC: Box = { x: 20, y: 80, w: 170, h: 250 };
const FIRE_COLUMN: Box = { x: 20, y: 120, w: 160, h: 230 };
const waveBox = (w: number): Box => ({ x: 60, y: 10, w, h: 250 });
const BOLT_BEAM: Box = { x: 70, y: 110, w: 410, h: 130 };
const VINES: Box = { x: 60, y: 60, w: 410, h: 180 };

/** His four elements share one input (quarter-circle forward + punch) and take turns: Fire, Water, Electricity, Nature. */
const specials: SpecialSpec[] = [
  {
    id: 'fire-chop', name: 'Fire Rising Chop', kind: 'special', motion: 'qcf', group: 'P',
    // An uppercut wrapped in fire: beats attacks while it starts, knocks down, easy to punish if it misses.
    build: (st) => ({
      frames: [
        { sprite: 'fire-chop_01', ticks: pick(st, 4, 5, 6), body: 'crouch', flags: ['strikeInvuln'] },
        { sprite: 'fire-chop_02', ticks: 6, body: 'stand', hitbox: FIRE_ARC, flags: ['strikeInvuln'] },
        { sprite: 'fire-chop_03', ticks: 8, body: 'stand', hitbox: FIRE_COLUMN },
        { sprite: 'fire-chop_03', ticks: pick(st, 22, 26, 30), body: 'stand' },
      ],
      hit: { damage: pick(st, 100, 115, 130), stun: 80, hitstun: 20, blockstun: 16, hitstop: 12, pushback: 45, level: 'mid', knockdown: true },
    }),
  },
  {
    id: 'water-wave', name: 'Water Wave', kind: 'special', motion: 'qcf', group: 'P',
    // A wave that rolls out to mid range and washes the opponent back.
    build: (st) => ({
      frames: [
        { sprite: 'water-wave_01', ticks: pick(st, 10, 12, 14), body: 'stand' },
        { sprite: 'water-wave_02', ticks: 4, body: 'stand', hitbox: { x: 60, y: 90, w: 180, h: 165 } },
        { sprite: 'water-wave_03', ticks: 8, body: 'stand', hitbox: waveBox(pick(st, 300, 330, 360)) },
        { sprite: 'water-wave_01', ticks: 22, body: 'stand' },
      ],
      hit: { damage: pick(st, 80, 90, 100), stun: 70, hitstun: 22, blockstun: 16, hitstop: 10, pushback: 90, level: 'mid', knockdown: false },
    }),
  },
  {
    id: 'bolt-strike', name: 'Bolt Strike', kind: 'special', motion: 'qcf', group: 'P',
    // Slow to charge, then a lightning beam across most of the screen that leaves the opponent shocked.
    build: (st) => ({
      frames: [
        { sprite: 'bolt-strike_01', ticks: 10, body: 'stand' },
        { sprite: 'bolt-strike_02', ticks: pick(st, 8, 10, 12), body: 'stand' },
        { sprite: 'bolt-strike_03', ticks: 8, body: 'stand', hitbox: BOLT_BEAM },
        { sprite: 'bolt-strike_03', ticks: 4, body: 'stand' },
        { sprite: 'bolt-strike_01', ticks: 18, body: 'stand' },
      ],
      hit: { damage: pick(st, 90, 100, 110), stun: 110, hitstun: 26, blockstun: 18, hitstop: 14, pushback: 50, level: 'mid', knockdown: false },
    }),
  },
  {
    id: 'vine-grasp', name: 'Vine Grasp', kind: 'special', motion: 'qcf', group: 'P',
    // Vines shoot along the ground and hold the opponent in place long enough to follow up.
    build: (st) => ({
      frames: [
        { sprite: 'vine-grasp_01', ticks: pick(st, 10, 12, 14), body: 'stand' },
        { sprite: 'vine-grasp_02', ticks: 4, body: 'stand', hitbox: { x: 40, y: 0, w: 150, h: 200 } },
        { sprite: 'vine-grasp_03', ticks: 10, body: 'stand', hitbox: VINES },
        { sprite: 'vine-grasp_01', ticks: 22, body: 'stand' },
      ],
      hit: { damage: pick(st, 70, 80, 90), stun: 70, hitstun: 34, blockstun: 14, hitstop: 10, pushback: 10, level: 'mid', knockdown: false },
    }),
  },
  {
    id: 'elemental-storm', name: 'Elemental Storm', kind: 'super', motion: 'qcf2', group: 'P',
    // All four elements, one after another; no art of its own yet, so it uses the element frames.
    build: () => {
      const hit = (sprite: string, hitbox: Box, group: number): SpecialFrameSpec => ({ sprite, ticks: 6, body: 'stand', hitbox, hitGroup: group });
      return {
        frames: [
          { sprite: 'bolt-strike_02', ticks: 1, body: 'stand', flags: ['strikeInvuln'] },
          { ...hit('fire-chop_03', FIRE_COLUMN, 0), flags: ['strikeInvuln'] },
          hit('water-wave_03', waveBox(330), 1),
          hit('bolt-strike_03', BOLT_BEAM, 2),
          { sprite: 'vine-grasp_03', ticks: 8, body: 'stand', hitbox: VINES, hitGroup: 3, hit: { damage: 120, knockdown: true, hitstop: 14, pushback: 80 } },
          { sprite: 'vine-grasp_01', ticks: 26, body: 'stand' },
        ],
        hit: { damage: 60, stun: 0, hitstun: 24, blockstun: 18, hitstop: 8, pushback: 10, level: 'mid', knockdown: false },
      };
    },
  },
];

const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

export const legament = buildFighter({
  id: 'legament',
  name: 'Legament',
  size: 'tall',
  health: 1000,
  stunLimit: 520,
  walkForward: 320,
  walkBack: 260,
  jump: { height: 210, duration: 46, forwardSpeed: 380 },
  colors: { primary: '#1e5fd8', secondary: '#f2c200' },
  specialCycle: [
    { moveId: 'fire-chop', label: 'FIRE', color: '#ff8a3d' },
    { moveId: 'water-wave', label: 'WATER', color: '#4cc3ff' },
    { moveId: 'bolt-strike', label: 'ELECTRICITY', color: '#d7ecff' },
    { moveId: 'vine-grasp', label: 'NATURE', color: '#6fdc5c' },
  ],
}, ['fire-chop', 'water-wave', 'bolt-strike', 'vine-grasp'], specials, {
  // His arms and legs are shorter than the template's, so his normals reach where his art does.
  normalHitboxes: {
    'stand-lp': b(40, 160, 92, 45), 'stand-mp': b(35, 155, 70, 55), 'stand-hp': b(35, 160, 72, 60),
    'stand-lk': b(30, 100, 90, 70), 'stand-mk': b(50, 170, 130, 80), 'stand-hk': b(50, 230, 120, 90),
    'crouch-lp': b(35, 95, 75, 45), 'crouch-mp': b(35, 100, 95, 50), 'crouch-hp': b(35, 50, 100, 75),
    'crouch-mk': b(50, 0, 115, 50), 'crouch-hk': b(50, 0, 110, 60),
    'jump-lp': b(35, 140, 90, 60), 'jump-mp': b(35, 140, 90, 60), 'jump-hp': b(35, 120, 95, 80),
    'jump-lk': b(30, 100, 105, 75), 'jump-mk': b(30, 100, 105, 75), 'jump-hk': b(30, 20, 120, 90),
  },
});
