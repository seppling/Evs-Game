export const TICK_MS = 1000 / 60;
export const MAX_TICKS_PER_FRAME = 4;
export const MAX_ELAPSED_MS = 250;
/**
 * A frame time this close to a whole number of ticks counts as exactly that many. Browsers report
 * frame times that wobble by fractions of a millisecond; without this, a 60 Hz screen sits right on
 * a tick boundary and about half its frames run 0 or 2 ticks instead of 1 (stutter, and an input
 * that shows a frame late).
 */
export const SNAP_MS = 2;

/**
 * Fixed-timestep accumulator. Returns how many simulation ticks to run this frame.
 * When it falls behind it drops the backlog (the game slows down) instead of racing to catch up.
 */
export function advanceClock(accMs: number, elapsedMs: number): { ticks: number; accMs: number } {
  let elapsed = Math.min(MAX_ELAPSED_MS, Math.max(0, elapsedMs));
  const whole = Math.round(elapsed / TICK_MS);
  if (whole >= 1 && Math.abs(elapsed - whole * TICK_MS) < SNAP_MS) elapsed = whole * TICK_MS;
  let acc = accMs + elapsed;
  const ticks = Math.min(Math.floor((acc + 1e-6) / TICK_MS), MAX_TICKS_PER_FRAME);
  acc = ticks === MAX_TICKS_PER_FRAME ? 0 : Math.max(0, acc - ticks * TICK_MS);
  return { ticks, accMs: acc };
}
