import { DEFAULT_CONFIG } from '../engine/match';
import type { MatchConfig } from '../engine/types';
import { FIGHTER_IDS } from '../fighters/index';

/** Stages with art in public/assets/stages. */
export const STAGE_IDS: readonly string[] = ['diner-street'];

/** stage null is the plain backdrop. */
export interface Setup { p1: string; p2: string; stage: string | null; config: MatchConfig }

function intInRange(v: string | null, min: number, max: number): number | null {
  if (v === null || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
}

/** Reads ?p1=&p2=&stage=&time=&rounds= (for testing and quick setups). Anything invalid falls back to its default. */
export function parseSetup(search: string): Setup {
  const q = new URLSearchParams(search);
  const fighter = (key: string, fallback: string) => {
    const v = q.get(key);
    return v !== null && FIGHTER_IDS.includes(v) ? v : fallback;
  };
  const time = q.get('time');
  const easy = q.get('easy');
  return {
    p1: fighter('p1', 'mohawk-man'),
    p2: fighter('p2', 'legament'),
    stage: q.get('stage') === 'none' ? null : STAGE_IDS.find((id) => id === q.get('stage')) ?? STAGE_IDS[0]!,
    config: {
      roundsToWin: intInRange(q.get('rounds'), 1, 3) ?? DEFAULT_CONFIG.roundsToWin,
      roundSeconds: time === 'none' ? null : intInRange(time, 1, 99) ?? DEFAULT_CONFIG.roundSeconds,
      easy: easy === '1' ? [true, false] : easy === '2' ? [false, true] : easy === '12' ? [true, true] : [false, false],
      easyDamage: DEFAULT_CONFIG.easyDamage,
    },
  };
}
