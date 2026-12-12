import { CPU_LEVELS, type CpuLevel } from '../ai/cpu';
import { DEFAULT_CONFIG } from '../engine/match';
import type { MatchConfig } from '../engine/types';
import { FIGHTER_IDS } from '../fighters/index';

/** Who Player 2 is: a person, or the CPU at a difficulty. */
export type Opponent = 'human' | CpuLevel;
export const OPPONENTS: readonly Opponent[] = [...CPU_LEVELS, 'human'];

export interface Setup { p1: string; p2: string; config: MatchConfig; opponent: Opponent; touch: boolean }

/** Choices remembered from the last visit (title-screen picks). */
export interface Prefs { p1?: string; p2?: string; opponent?: string; easy?: boolean }

function intInRange(v: string | null, min: number, max: number): number | null {
  if (v === null || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
}

const isFighter = (v: string | null | undefined): v is string => !!v && FIGHTER_IDS.includes(v);
const isOpponent = (v: string | null | undefined): v is Opponent => !!v && (OPPONENTS as readonly string[]).includes(v);

/**
 * Reads ?p1=&p2=&time=&rounds=&easy=&cpu=&touch= (for testing and quick setups). Anything invalid falls back:
 * to the remembered choice if there is one, then to the default. On a touch screen the default is
 * a CPU opponent on Easy, with Easy specials on for Player 1.
 */
export function parseSetup(search: string, opts: { prefs?: Prefs; touchDetected?: boolean } = {}): Setup {
  const q = new URLSearchParams(search);
  const prefs = opts.prefs ?? {};
  const touchParam = q.get('touch');
  const touch = touchParam === '1' ? true : touchParam === '0' ? false : !!opts.touchDetected;
  const fighter = (key: 'p1' | 'p2', fallback: string) => {
    const v = q.get(key);
    return isFighter(v) ? v : isFighter(prefs[key]) ? prefs[key] : fallback;
  };
  const cpu = q.get('cpu');
  const opponent: Opponent = cpu === 'off' ? 'human' : isOpponent(cpu) ? cpu : isOpponent(prefs.opponent) ? prefs.opponent : touch ? 'easy' : 'human';
  const time = q.get('time');
  const easy = q.get('easy');
  const p1Easy = prefs.easy ?? touch;
  return {
    p1: fighter('p1', 'mohawk-man'),
    p2: fighter('p2', 'spin-kicker'),
    opponent,
    touch,
    config: {
      roundsToWin: intInRange(q.get('rounds'), 1, 3) ?? DEFAULT_CONFIG.roundsToWin,
      roundSeconds: time === 'none' ? null : intInRange(time, 1, 99) ?? DEFAULT_CONFIG.roundSeconds,
      easy: easy === '1' ? [true, false] : easy === '2' ? [false, true] : easy === '12' ? [true, true] : easy === '0' ? [false, false] : [p1Easy, false],
      easyDamage: DEFAULT_CONFIG.easyDamage,
    },
  };
}

const PREFS_KEY = 'evs-game:prefs';

export function loadPrefs(storage: Pick<Storage, 'getItem'> | null | undefined): Prefs {
  try {
    const v: unknown = JSON.parse(storage?.getItem(PREFS_KEY) ?? 'null');
    if (!v || typeof v !== 'object') return {};
    const o = v as Record<string, unknown>;
    const str = (x: unknown) => (typeof x === 'string' ? x : undefined);
    const out: Prefs = {};
    const p1 = str(o.p1), p2 = str(o.p2), opponent = str(o.opponent);
    if (p1) out.p1 = p1;
    if (p2) out.p2 = p2;
    if (opponent) out.opponent = opponent;
    if (typeof o.easy === 'boolean') out.easy = o.easy;
    return out;
  } catch {
    return {};
  }
}

export function savePrefs(storage: Pick<Storage, 'setItem'> | null | undefined, prefs: Prefs): void {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Private browsing or storage full: the choices just aren't remembered.
  }
}
