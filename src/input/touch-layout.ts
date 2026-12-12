import { CAMERA_HEIGHT, CAMERA_WIDTH } from '../engine/constants';
import type { InputButton } from './types';

/** Where the on-screen controls go, in CSS pixels. Pure, so it can be tested without a browser. */

export interface Circle { x: number; y: number; r: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
export const NO_INSETS: Insets = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

export interface TouchButton { id: InputButton; label: string; c: Circle }

export interface TouchLayout {
  portrait: boolean;
  /** Where the game picture goes (it is fitted 16:9 inside this). */
  game: Rect;
  /** The stick's resting place; it moves to wherever a thumb lands inside `stickZone`. */
  stick: Circle;
  stickZone: Rect;
  buttons: TouchButton[];
  pause: Circle;
}

const LABELS: Record<InputButton, string> = {
  LP: 'LP', MP: 'MP', HP: 'HP', LK: 'LK', MK: 'MK', HK: 'HK', THROW: 'THROW', SPECIAL: 'SPECIAL',
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Landscape: the game fills the screen and the controls sit over its bottom corners.
 * Portrait: the game sits at the top and the controls fill the space below it.
 */
export function touchLayout(w: number, h: number, inset: Insets = NO_INSETS): TouchLayout {
  const portrait = h > w;
  const margin = 12;
  const left = inset.left + margin, right = w - inset.right - margin, bottom = h - inset.bottom - margin;
  const r = Math.round(clamp(Math.min(w, h) * 0.085, 22, 40));
  const gap = Math.round(r * 0.35);
  const pitch = 2 * r + gap;
  const button = (id: InputButton, col: number, row: number): TouchButton => ({
    id, label: LABELS[id], c: { x: right - r - col * pitch, y: bottom - r - row * pitch, r },
  });
  const stickR = Math.round(r * 1.7);

  if (!portrait) {
    const game: Rect = { x: inset.left, y: 0, w: w - inset.left - inset.right, h };
    // Columns counted from the right: heavy, medium, light, then Throw/Special. Kicks below punches.
    const buttons = [
      button('HK', 0, 0), button('MK', 1, 0), button('LK', 2, 0), button('SPECIAL', 3, 0),
      button('HP', 0, 1), button('MP', 1, 1), button('LP', 2, 1), button('THROW', 3, 1),
    ];
    const stick: Circle = { x: left + stickR, y: bottom - stickR, r: stickR };
    const top = inset.top + h * 0.2;
    return {
      portrait, game, stick, buttons,
      stickZone: { x: 0, y: top, w: w * 0.42, h: h - top },
      pause: { x: left + 18, y: inset.top + margin + 18, r: 18 },
    };
  }

  const gameH = Math.round((w * CAMERA_HEIGHT) / CAMERA_WIDTH);
  const game: Rect = { x: 0, y: inset.top, w, h: gameH };
  const buttons = [
    button('HK', 0, 0), button('MK', 1, 0), button('LK', 2, 0),
    button('HP', 0, 1), button('MP', 1, 1), button('LP', 2, 1),
    button('SPECIAL', 0, 2), button('THROW', 1, 2),
  ];
  const controlsTop = game.y + game.h;
  const stickY = Math.max(controlsTop + stickR + 60, bottom - pitch - stickR * 0.5);
  return {
    portrait, game, buttons,
    stick: { x: left + stickR, y: stickY, r: stickR },
    stickZone: { x: 0, y: controlsTop + 40, w: w * 0.45, h: h - controlsTop - 40 },
    pause: { x: w / 2, y: controlsTop + 28, r: 18 },
  };
}

const inside = (c: Circle, x: number, y: number, scale = 1) => (x - c.x) ** 2 + (y - c.y) ** 2 <= (c.r * scale) ** 2;
export const inRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
export const onPause = (l: TouchLayout, x: number, y: number) => inside(l.pause, x, y, 1.4);

/** The button under a point. Touches a little outside a button still count; the nearest button wins. */
export function buttonAt(l: TouchLayout, x: number, y: number): InputButton | null {
  let best: { id: InputButton; d: number } | null = null;
  for (const b of l.buttons) {
    const d = Math.hypot(x - b.c.x, y - b.c.y);
    if (d <= b.c.r * 1.2 && (!best || d < best.d)) best = { id: b.id, d };
  }
  return best?.id ?? null;
}

/**
 * 8-way direction of a stick pushed (dx, dy) in screen pixels (dy down), as game input (y 1 = up).
 * Within the dead zone it is neutral. Each direction gets an equal 45° slice.
 */
export function stickDirection(dx: number, dy: number, deadZone: number): { x: -1 | 0 | 1; y: -1 | 0 | 1 } {
  if (Math.hypot(dx, dy) < deadZone) return { x: 0, y: 0 };
  const slice = ((Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  const DIRS: readonly [-1 | 0 | 1, -1 | 0 | 1][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const [x, y] = DIRS[slice]!;
  return { x, y };
}

/** Moves a floating stick's centre so the thumb is never further than `radius` from it (pulling it along). */
export function dragOrigin(origin: { x: number; y: number }, x: number, y: number, radius: number): { x: number; y: number } {
  const dx = x - origin.x, dy = y - origin.y, d = Math.hypot(dx, dy);
  if (d <= radius) return origin;
  const k = (d - radius) / d;
  return { x: origin.x + dx * k, y: origin.y + dy * k };
}
