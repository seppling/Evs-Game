import { expect, test } from 'vitest';
import { buttonAt, dragOrigin, inRect, onPause, stickDirection, touchLayout } from '../../../src/input/touch-layout';
import { INPUT_BUTTONS } from '../../../src/input/types';

const IPHONE_LANDSCAPE = { w: 844, h: 390, insets: { top: 0, right: 47, bottom: 21, left: 47 } };
const IPHONE_PORTRAIT = { w: 390, h: 844, insets: { top: 47, right: 0, bottom: 34, left: 0 } };

test('stick: 8 directions, up is +y, and a dead zone', () => {
  expect(stickDirection(3, 2, 10)).toEqual({ x: 0, y: 0 });
  expect(stickDirection(30, 0, 10)).toEqual({ x: 1, y: 0 });
  expect(stickDirection(-30, 0, 10)).toEqual({ x: -1, y: 0 });
  expect(stickDirection(0, -30, 10)).toEqual({ x: 0, y: 1 });
  expect(stickDirection(0, 30, 10)).toEqual({ x: 0, y: -1 });
  expect(stickDirection(30, 30, 10)).toEqual({ x: 1, y: -1 });
  expect(stickDirection(-30, -30, 10)).toEqual({ x: -1, y: 1 });
  // 20° above horizontal is still plain forward; 25° is up-forward.
  const at = (deg: number) => stickDirection(Math.cos((deg * Math.PI) / 180) * 40, -Math.sin((deg * Math.PI) / 180) * 40, 10);
  expect(at(20)).toEqual({ x: 1, y: 0 });
  expect(at(25)).toEqual({ x: 1, y: 1 });
  expect(at(-160)).toEqual({ x: -1, y: 0 });
});

test('REVIEW FOCUS: a thumb rolling ↓ ↘ → reads as down, down-forward, forward', () => {
  const path = [[0, 30], [21, 21], [30, 0]].map(([dx, dy]) => stickDirection(dx!, dy!, 10));
  expect(path).toEqual([{ x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 0 }]);
});

test('the floating stick follows a thumb that goes past its edge', () => {
  expect(dragOrigin({ x: 0, y: 0 }, 30, 0, 50)).toEqual({ x: 0, y: 0 });
  expect(dragOrigin({ x: 0, y: 0 }, 80, 0, 50)).toEqual({ x: 30, y: 0 });
  // Pulled along, reversing direction takes only a short move back.
  const o = dragOrigin({ x: 0, y: 0 }, 200, 0, 50);
  expect(stickDirection(150 - o.x, 0, 14)).toEqual({ x: 0, y: 0 });
  expect(stickDirection(120 - o.x, 0, 14)).toEqual({ x: -1, y: 0 });
});

for (const [name, s] of Object.entries({ landscape: IPHONE_LANDSCAPE, portrait: IPHONE_PORTRAIT })) {
  test(`REVIEW FOCUS: ${name} iPhone layout: every control on screen, clear of the notch and home bar, none overlapping`, () => {
    const l = touchLayout(s.w, s.h, s.insets);
    expect(l.portrait).toBe(name === 'portrait');
    expect(l.buttons.map((b) => b.id).sort()).toEqual([...INPUT_BUTTONS].sort());
    const circles = [...l.buttons.map((b) => b.c), l.stick, l.pause];
    for (const c of circles) {
      expect(c.x - c.r).toBeGreaterThanOrEqual(s.insets.left);
      expect(c.x + c.r).toBeLessThanOrEqual(s.w - s.insets.right);
      expect(c.y - c.r).toBeGreaterThanOrEqual(s.insets.top);
      expect(c.y + c.r).toBeLessThanOrEqual(s.h - s.insets.bottom);
    }
    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const a = circles[i]!, b = circles[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
      }
    }
    // Buttons are at least 44 pt across (Apple's minimum touch target).
    for (const b of l.buttons) expect(2 * b.c.r).toBeGreaterThanOrEqual(44);
    // The stick's home is inside the zone that grabs it.
    expect(inRect(l.stickZone, l.stick.x, l.stick.y)).toBe(true);
    // No button sits in the stick zone.
    for (const b of l.buttons) expect(inRect(l.stickZone, b.c.x, b.c.y)).toBe(false);
  });
}

test('portrait puts the game at the top, full width, 16:9', () => {
  const l = touchLayout(IPHONE_PORTRAIT.w, IPHONE_PORTRAIT.h, IPHONE_PORTRAIT.insets);
  expect(l.game).toEqual({ x: 0, y: 47, w: 390, h: 219 });
  for (const b of l.buttons) expect(b.c.y - b.c.r).toBeGreaterThan(l.game.y + l.game.h);
  expect(l.stick.y - l.stick.r).toBeGreaterThan(l.game.y + l.game.h);
});

test('buttonAt finds the button under a finger, a little outside it too, and nothing far away', () => {
  const l = touchLayout(IPHONE_LANDSCAPE.w, IPHONE_LANDSCAPE.h, IPHONE_LANDSCAPE.insets);
  for (const b of l.buttons) {
    expect(buttonAt(l, b.c.x, b.c.y)).toBe(b.id);
    expect(buttonAt(l, b.c.x + b.c.r * 1.1, b.c.y)).not.toBeNull();
  }
  expect(buttonAt(l, 10, 10)).toBeNull();
  expect(onPause(l, l.pause.x, l.pause.y)).toBe(true);
  expect(onPause(l, l.stick.x, l.stick.y)).toBe(false);
});
