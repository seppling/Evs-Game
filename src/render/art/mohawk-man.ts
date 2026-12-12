import type { FighterArt } from '../animation';
import { FRAMES } from './mohawk-man-atlas';

/** `n('stand-light-punch', 2, 3)` → ['stand-light-punch_02', 'stand-light-punch_03']. */
const n = (base: string, ...nums: number[]): string[] => nums.map((i) => `${base}_${String(i).padStart(2, '0')}`);

/**
 * Normals have three move frames (startup, active, recovery). Each list below is spread over its frame's ticks,
 * so the most extended pose lines up with the hitbox. Moves without their own art yet borrow the nearest
 * drawn pose: crouching heavies use the medium ones, Karate Wave uses the two-handed thrust from the throw,
 * and Thousand Chops alternates the standing chops.
 */
export const MOHAWK_MAN_ART: FighterArt = {
  image: 'assets/fighters/mohawk-man/atlas.webp',
  frames: FRAMES,
  scale: 1.6,
  moves: {
    'stand-light-punch': [n('stand-light-punch', 2, 3), n('stand-light-punch', 4), n('stand-light-punch', 3, 1)],
    'stand-medium-punch': [n('stand-medium-punch', 1, 2), n('stand-medium-punch', 3), n('stand-medium-punch', 2)],
    'stand-heavy-punch': [n('stand-heavy-punch', 1, 2), n('stand-heavy-punch', 3), n('stand-heavy-punch', 3, 2)],
    'stand-light-kick': [n('stand-light-kick', 1, 2), n('stand-light-kick', 3), n('stand-light-kick', 2)],
    'stand-medium-kick': [n('stand-medium-kick', 1, 2), n('stand-medium-kick', 3), n('stand-medium-kick', 2)],
    'stand-heavy-kick': [n('stand-heavy-kick', 1, 2), n('stand-heavy-kick', 3), n('stand-heavy-kick', 3, 2)],
    'crouch-light-punch': [n('crouch-light-punch', 1, 2), n('crouch-light-punch', 3), n('crouch-light-punch', 2)],
    'crouch-medium-punch': [n('crouch-medium-punch', 1, 2), n('crouch-medium-punch', 3), n('crouch-medium-punch', 2)],
    'crouch-heavy-punch': [n('crouch-medium-punch', 1, 2), n('crouch-medium-punch', 3), n('crouch-medium-punch', 3, 2)],
    'crouch-light-kick': [n('crouch-light-kick', 1, 2), n('crouch-light-kick', 3), n('crouch-light-kick', 2)],
    'crouch-medium-kick': [n('crouch-medium-kick', 1, 2), n('crouch-medium-kick', 3), n('crouch-medium-kick', 2)],
    'crouch-heavy-kick': [n('crouch-medium-kick', 1, 2), n('crouch-medium-kick', 3), n('crouch-medium-kick', 3, 2)],
    'jump-punch': [n('jump-punch', 1, 2), n('jump-punch', 3), n('jump-punch', 2)],
    'jump-heavy-punch': [n('jump-heavy-punch', 1), n('jump-heavy-punch', 2), n('jump-heavy-punch', 2)],
    'jump-kick': [n('jump-kick', 1), n('jump-kick', 2, 3), n('jump-kick', 2)],
    'jump-heavy-kick': [n('jump-heavy-kick', 1, 2), n('jump-heavy-kick', 3), n('jump-heavy-kick', 3)],
    throw: [n('throw', 1), n('throw', 2, 2, 5)],
    'karate-wave': [n('stand-medium-punch', 2), n('throw', 2), n('throw', 2, 2, 5)],
    'mohawk-ram': [n('mohawk-ram', 2, 3), n('mohawk-ram', 4, 5, 5), n('mohawk-ram', 5, 6, 6)],
    'rising-chop': [n('rising-chop', 2), n('rising-chop', 3), n('rising-chop', 4), [...n('rising-chop', 4), ...n('jump', 3)]],
    super: [
      n('stand-heavy-punch', 2),
      n('stand-heavy-punch', 3), n('stand-medium-punch', 3), n('stand-heavy-punch', 3), n('stand-medium-punch', 3), n('stand-heavy-punch', 3),
      n('rising-chop', 3),
      n('rising-chop', 5, 5, 1),
    ],
  },
};
