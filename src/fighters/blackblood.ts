import type { Box } from '../engine/types';
import { buildFighter, type SpecialFrameSpec, type SpecialSpec } from './defaults';
import { pick } from './pick';

// Hitboxes follow his art (public/assets/fighters/blackblood), measured from the body in
// medium-fighter units and ending a little short of his fist, foot or ooze.
const specials: SpecialSpec[] = [
  {
    id: 'ooze-shot', name: 'Ooze Shot', kind: 'special', motion: 'qcf', group: 'P',
    // A heavy ball of ooze: slower than Mohawk Man's wave, but bigger and it hits a little harder.
    build: (st) => ({
      frames: [
        { sprite: 'ooze-shot_01', ticks: 13, body: 'stand' },
        { sprite: 'ooze-shot_03', ticks: 3, body: 'stand', spawnProjectile: true },
        { sprite: 'ooze-shot_03', ticks: 28, body: 'stand' },
      ],
      hit: { damage: 100, stun: 80, hitstun: 20, blockstun: 16, hitstop: 10, pushback: 45, level: 'mid', knockdown: false },
      projectile: {
        speed: pick(st, 400, 530, 660), spawn: { x: 150, y: 190 }, hitbox: { x: -35, y: -32, w: 70, h: 64 },
        lifetime: 170, hits: 1, super: false, visual: 'ooze-shot',
      },
    }),
  },
  {
    id: 'ooze-slam', name: 'Ooze Slam', kind: 'special', motion: 'qcb', group: 'P',
    // He hops forward with an arm full of ooze and splashes it down: slow, but it must be blocked standing.
    build: (st) => ({
      frames: [
        { sprite: 'ooze-slam_01', ticks: 13, body: 'stand' },
        { sprite: 'ooze-slam_02', ticks: 11, body: 'stand', velocity: { x: pick(st, 700, 1000, 1300), y: 0 } },
        { sprite: 'ooze-slam_03', ticks: 5, body: 'crouch', hitbox: { x: 0, y: 0, w: 160, h: 140 } },
        { sprite: 'ooze-slam_03', ticks: 24, body: 'crouch' },
      ],
      hit: { damage: pick(st, 90, 100, 110), stun: 90, hitstun: 22, blockstun: 14, hitstop: 12, pushback: 40, level: 'overhead', knockdown: false },
    }),
  },
  {
    id: 'ooze-uppercut', name: 'Ooze Uppercut', kind: 'special', motion: 'dp', group: 'P',
    // Anti-air: beats attacks while it starts, knocks down, easy to punish if it misses.
    build: (st) => ({
      frames: [
        { sprite: 'uppercut_01', ticks: pick(st, 4, 5, 6), body: 'crouch', flags: ['strikeInvuln'] },
        { sprite: 'uppercut_03', ticks: 4, body: 'stand', hitbox: { x: 30, y: 130, w: 130, h: 150 }, flags: ['strikeInvuln'] },
        { sprite: 'uppercut_04', ticks: 8, body: 'stand', hitbox: { x: 10, y: 170, w: 100, h: 180 } },
        { sprite: 'uppercut_05', ticks: pick(st, 24, 28, 32), body: 'stand' },
      ],
      hit: { damage: pick(st, 105, 120, 135), stun: 90, hitstun: 20, blockstun: 16, hitstop: 12, pushback: 45, level: 'mid', knockdown: true },
    }),
  },
  {
    id: 'ooze-eruption', name: 'Ooze Eruption', kind: 'super', motion: 'qcf2', group: 'P',
    // Ooze bursts up all around him, higher each time. Short reach, but it covers both sides and the air above.
    build: () => {
      const burst = (sprite: string, hitbox: Box, group: number): SpecialFrameSpec => ({
        sprite, ticks: 7, body: 'stand', hitbox, hitGroup: group, ...(group < 2 ? { flags: ['strikeInvuln' as const] } : {}),
      });
      return {
        frames: [
          { sprite: 'super_01', ticks: 1, body: 'stand', flags: ['strikeInvuln'] },
          burst('super_02', { x: -135, y: 0, w: 260, h: 160 }, 0),
          burst('super_03', { x: -140, y: 0, w: 270, h: 240 }, 1),
          burst('super_04', { x: -140, y: 0, w: 275, h: 310 }, 2),
          { sprite: 'super_05', ticks: 14, body: 'stand', hitbox: { x: -165, y: 0, w: 315, h: 320 }, hitGroup: 3, hit: { damage: 150, knockdown: true, hitstop: 14, pushback: 80 } },
          { sprite: 'super_05', ticks: 28, body: 'stand' },
        ],
        hit: { damage: 50, stun: 0, hitstun: 24, blockstun: 18, hitstop: 8, pushback: 5, level: 'mid', knockdown: false },
      };
    },
  },
];

const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

export const blackblood = buildFighter({
  id: 'blackblood',
  name: 'Blackblood',
  size: 'tall',
  health: 1050,
  stunLimit: 520,
  walkForward: 300,
  walkBack: 240,
  jump: { height: 205, duration: 46, forwardSpeed: 370 },
  colors: { primary: '#e8d8bc', secondary: '#15131a' },
}, ['ooze-shot', 'ooze-slam', 'ooze-uppercut'], specials, {
  normalHitboxes: {
    'stand-lp': b(40, 180, 115, 45), 'stand-mp': b(40, 170, 120, 95), 'stand-hp': b(40, 145, 115, 80),
    'stand-lk': b(30, 95, 120, 60), 'stand-mk': b(30, 105, 130, 70), 'stand-hk': b(30, 105, 135, 75),
    'crouch-lp': b(40, 70, 110, 50), 'crouch-mp': b(40, 70, 115, 55), 'crouch-hp': b(20, 170, 95, 170),
    'crouch-lk': b(40, 0, 115, 45), 'crouch-mk': b(40, 0, 120, 50), 'crouch-hk': b(40, 0, 155, 85),
    'jump-lp': b(40, 115, 125, 75), 'jump-mp': b(40, 115, 125, 75), 'jump-hp': b(30, 85, 115, 85),
    'jump-lk': b(30, 90, 125, 70), 'jump-mk': b(30, 90, 125, 70), 'jump-hk': b(30, 100, 135, 80),
  },
});
