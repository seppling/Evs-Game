import type { ArtTable } from '../poses';

const f = (anim: string, ...ns: number[]): string[] => ns.map((n) => `${anim}_${String(n).padStart(2, '0')}`);

/**
 * Blackblood's art (public/assets/fighters/blackblood). His sheet has no standing kicks, medium
 * punches or light sweeps, so those moves borrow his closest drawn attack: the ooze hook that starts
 * his uppercut, his jumping kicks (drawn on one planted foot) and the low leg of his sweep. Attacks
 * start on a frame that differs from his idle, so a press shows straight away.
 */
export const blackbloodArt: ArtTable = {
  walk: f('walk', 1, 2, 3, 4, 5, 6),
  moves: {
    'stand-light-punch': [f('stand-light-punch', 2), f('stand-light-punch', 3), f('stand-light-punch', 2, 4)],
    'stand-medium-punch': [f('uppercut', 2, 5), f('uppercut', 3), f('uppercut', 3, 5)],
    'stand-heavy-punch': [f('stand-heavy-punch', 2, 3), f('stand-heavy-punch', 4), f('stand-heavy-punch', 4, 4, 5)],
    'stand-light-kick': [f('jump-kick', 2), f('jump-kick', 4), f('jump-kick', 4, 2)],
    'stand-medium-kick': [f('jump-kick', 2, 4), f('jump-kick', 3), f('jump-kick', 3, 2)],
    'stand-heavy-kick': [f('jump-kick', 1, 2, 4), f('jump-kick', 3), [...f('jump-kick', 3, 3, 5), 'stand-light-punch_04']],
    'crouch-light-punch': [f('crouch-light-punch', 2), f('crouch-light-punch', 3), f('crouch-light-punch', 3, 4)],
    'crouch-medium-punch': [f('crouch-light-punch', 1, 2), f('crouch-light-punch', 3), f('crouch-light-punch', 3, 2, 4)],
    'crouch-heavy-punch': [f('uppercut', 1, 2, 3), f('uppercut', 4), [...f('uppercut', 4, 5), 'crouch_01']],
    'crouch-light-kick': [f('crouch-heavy-kick', 1), f('crouch-heavy-kick', 2), f('crouch-heavy-kick', 2, 4)],
    'crouch-medium-kick': [f('crouch-heavy-kick', 1), f('crouch-heavy-kick', 2), f('crouch-heavy-kick', 2, 1, 4)],
    'crouch-heavy-kick': [f('crouch-heavy-kick', 1, 2), f('crouch-heavy-kick', 3), f('crouch-heavy-kick', 3, 2, 4)],
    'jump-punch': [f('jump-punch', 2), f('jump-punch', 3), f('jump-punch', 3)],
    'jump-heavy-punch': [f('jump-punch', 2, 3), f('jump-punch', 4), f('jump-punch', 4)],
    'jump-kick': [f('jump-kick', 2), f('jump-kick', 4), f('jump-kick', 4)],
    'jump-heavy-kick': [f('jump-kick', 2, 4), f('jump-kick', 3), f('jump-kick', 3, 5)],
    // An open-handed reach for the grab; once he has someone, throw_02 to throw_05 play as drawn.
    'throw': [f('ooze-shot', 3), f('ooze-shot', 3, 1)],
    'ooze-shot': [f('ooze-shot', 1, 2), f('ooze-shot', 3), f('ooze-shot', 3, 3, 1)],
    'ooze-slam': [f('throw', 3), f('throw', 4), f('throw', 5), [...f('throw', 5, 5), 'crouch_01']],
    'uppercut': [f('uppercut', 1, 2), f('uppercut', 3), f('uppercut', 4), f('uppercut', 4, 5)],
    // The ooze sinks back the way it came.
    'super': [f('super', 1), f('super', 2), f('super', 3), f('super', 4), f('super', 5), f('super', 5, 4, 3, 2)],
  },
  standIns: {
    'jump-flip_01': 'jump_02',
    'hit-light_01': 'hit-heavy_02', 'hit-crouch_01': 'hit-light_02',
    'block-crouch_01': 'crouch_02',
    'dizzy_01': 'hit-light_02', 'dizzy_02': 'hit-heavy_02', 'dizzy_03': 'hit-light_02',
    'lose_01': 'getup_02',
  },
};
