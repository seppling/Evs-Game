import type { ArtTable } from '../poses';

const f = (anim: string, ...ns: number[]): string[] => ns.map((n) => `${anim}_${String(n).padStart(2, '0')}`);

/**
 * Legament's art (public/assets/fighters/legament). His specials need no entries: each data frame
 * names its own element frame. Poses he has no art for borrow the closest one he has.
 */
export const legamentArt: ArtTable = {
  moves: {
    'stand-light-punch': [f('stand-light-punch', 1, 2), f('stand-light-punch', 3), f('stand-light-punch', 3, 2)],
    'stand-medium-punch': [f('stand-medium-punch', 1, 2), f('stand-medium-punch', 3), f('stand-medium-punch', 3, 2)],
    'stand-heavy-punch': [f('stand-heavy-punch', 1, 2), f('stand-heavy-punch', 3), f('stand-heavy-punch', 3, 2, 1)],
    'stand-light-kick': [f('stand-light-kick', 1), f('stand-light-kick', 2), f('stand-light-kick', 2, 1)],
    'stand-medium-kick': [f('stand-medium-kick', 1), f('stand-medium-kick', 2), f('stand-medium-kick', 2, 1)],
    'stand-heavy-kick': [f('stand-heavy-kick', 1, 2), f('stand-heavy-kick', 3), f('stand-heavy-kick', 3, 2, 1)],
    'crouch-light-punch': [f('crouch-light-punch', 1), f('crouch-light-punch', 2), f('crouch-light-punch', 2, 1)],
    'crouch-medium-punch': [f('crouch-medium-punch', 1), f('crouch-medium-punch', 2), f('crouch-medium-punch', 2, 1)],
    'crouch-heavy-punch': [f('crouch-heavy-punch', 1), f('crouch-heavy-punch', 2), f('crouch-heavy-punch', 2, 1)],
    'crouch-light-kick': [f('crouch-light-kick', 1), f('crouch-light-kick', 2), f('crouch-light-kick', 2, 1)],
    'crouch-medium-kick': [f('crouch-medium-kick', 1), f('crouch-medium-kick', 2), f('crouch-medium-kick', 2, 1)],
    'crouch-heavy-kick': [f('crouch-heavy-kick', 1, 2), f('crouch-heavy-kick', 3), f('crouch-heavy-kick', 3, 1)],
    'jump-punch': [f('jump-punch', 1), f('jump-punch', 2), f('jump-punch', 2)],
    'jump-heavy-punch': [f('jump-punch', 1), f('jump-punch', 2), f('jump-punch', 2)],
    'jump-kick': [f('jump-kick', 1), f('jump-kick', 2), f('jump-kick', 2)],
    'jump-heavy-kick': [f('jump-heavy-kick', 1, 2), f('jump-heavy-kick', 3), f('jump-heavy-kick', 3)],
    'throw': [f('throw', 1), f('throw', 1)],
  },
  standIns: {
    // His sheets name these differently, or don't have them yet.
    'hit-light_01': 'hit-high_01', 'hit-light_02': 'hit-high_02',
    'hit-heavy_01': 'hit-high_01', 'hit-heavy_02': 'hit-high_02',
    'hit-crouch_01': 'hit-low_01',
    'block-crouch_01': 'crouch_02',
    'block-hit_01': 'block-stand_02',
    'throw_04': 'throw_03', 'throw_05': 'throw_03',
    'dizzy_01': 'hit-high_01', 'dizzy_02': 'hit-high_02', 'dizzy_03': 'hit-high_01',
    'lose_01': 'hit-low_02',
    'crouch-heavy-punch_03': 'crouch-heavy-punch_01',
  },
};
