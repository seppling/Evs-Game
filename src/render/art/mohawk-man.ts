import type { ArtTable } from '../poses';

const f = (anim: string, ...ns: number[]): string[] => ns.map((n) => `${anim}_${String(n).padStart(2, '0')}`);

/**
 * Mohawk Man's art (public/assets/fighters/mohawk-man). His sheets have more frames per move than the
 * move data, so most moves list which frames play during startup, active and recovery. Standing
 * attacks start on their _02 frame: each _01 is a front-facing guard that looks like his idle, and
 * showing it first made the button seem not to respond for the first few ticks.
 */
export const mohawkManArt: ArtTable = {
  moves: {
    'stand-light-punch': [f('stand-light-punch', 2, 3), f('stand-light-punch', 4), f('stand-light-punch', 4, 3)],
    'stand-medium-punch': [f('stand-medium-punch', 2), f('stand-medium-punch', 3), f('stand-medium-punch', 3, 2)],
    'stand-heavy-punch': [f('stand-heavy-punch', 2), f('stand-heavy-punch', 3), f('stand-heavy-punch', 3, 3, 1)],
    'stand-light-kick': [f('stand-light-kick', 2), f('stand-light-kick', 3), f('stand-light-kick', 4, 2)],
    'stand-medium-kick': [f('stand-medium-kick', 2), f('stand-medium-kick', 3), f('stand-medium-kick', 3, 2)],
    'stand-heavy-kick': [f('stand-heavy-kick', 2), f('stand-heavy-kick', 3), f('stand-heavy-kick', 3, 2, 1)],
    'crouch-light-punch': [f('crouch-light-punch', 1, 2), f('crouch-light-punch', 3), f('crouch-light-punch', 3, 2)],
    'crouch-medium-punch': [f('crouch-medium-punch', 1, 2), f('crouch-medium-punch', 3), f('crouch-medium-punch', 3, 2)],
    'crouch-light-kick': [f('crouch-light-kick', 1), f('crouch-light-kick', 2, 3), f('crouch-light-kick', 3, 1)],
    'crouch-medium-kick': [f('crouch-medium-kick', 1, 2), f('crouch-medium-kick', 3), f('crouch-medium-kick', 3, 2)],
    'jump-punch': [f('jump-punch', 1, 2), f('jump-punch', 3), f('jump-punch', 3)],
    'jump-heavy-punch': [f('jump-heavy-punch', 1), f('jump-heavy-punch', 2), f('jump-heavy-punch', 2)],
    'jump-kick': [f('jump-kick', 1), f('jump-kick', 2), f('jump-kick', 3)],
    'jump-heavy-kick': [f('jump-heavy-kick', 1, 2), f('jump-heavy-kick', 3), f('jump-heavy-kick', 3)],
    'throw': [f('throw', 1), f('throw', 1, 1, 5)],
    'mohawk-ram': [f('mohawk-ram', 2), f('mohawk-ram', 3, 4, 5, 5), f('mohawk-ram', 5, 3, 6)],
    'rising-chop': [f('rising-chop', 2), f('rising-chop', 3, 4), f('rising-chop', 4), [...f('rising-chop', 4, 4), 'jump_03']],
  },
  standIns: {
    // Not drawn yet: these borrow the closest pose he has.
    'crouch-heavy-punch_01': 'rising-chop_02',
    'crouch-heavy-punch_02': 'rising-chop_03',
    'crouch-heavy-punch_03': 'crouch-medium-punch_01',
    'crouch-heavy-kick_01': 'crouch-medium-kick_02',
    'crouch-heavy-kick_02': 'crouch-medium-kick_03',
    'crouch-heavy-kick_03': 'crouch-medium-kick_01',
    'hit-crouch_01': 'crouch_01',
    'block-crouch_01': 'crouch_02',
    'karate-wave_01': 'stand-heavy-punch_02',
    'karate-wave_02': 'stand-heavy-punch_03',
    'super_01': 'win_02',
    'super_02': 'stand-heavy-punch_03',
    'super_03': 'stand-medium-punch_03',
    'super_04': 'stand-heavy-punch_03',
  },
};
