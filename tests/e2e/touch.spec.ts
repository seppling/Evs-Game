import { expect, test, type Page } from '@playwright/test';

/** Raw touch events through the Chrome DevTools Protocol, so a finger can be held down and dragged. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number; id: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return { send };
}

const evs = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`window.__evs.${fn}`) as Promise<T>;

async function center(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = (await page.locator(selector).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Records every move P1 starts, every frame, so a quick one isn't missed between checks. */
async function watchP1Moves(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const w = window as unknown as { __moves: string[]; __evs: { state: () => { fighters: { moveId: string | null }[] } | null } };
    w.__moves = [];
    const loop = () => {
      const id = w.__evs.state()?.fighters[0]?.moveId;
      if (id && w.__moves.at(-1) !== id) w.__moves.push(id);
      requestAnimationFrame(loop);
    };
    loop();
  });
  return () => page.evaluate(() => (window as unknown as { __moves: string[] }).__moves);
}

async function startFight(page: Page, query: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/${query}`);
  await page.getByRole('button', { name: 'FIGHT!' }).tap();
  await expect.poll(() => evs<string>(page, 'state()?.phase'), { timeout: 5000 }).toBe('fight');
  return errors;
}

test('a phone gets touch controls, a CPU on Easy and Easy specials, and the title menu changes them', async ({ page }) => {
  await page.goto('/');
  expect(await evs(page, 'touch()')).toBe(true);
  expect(await evs(page, 'opponent()')).toBe('easy');
  await expect(page.getByRole('button', { name: 'Easy specials: On' })).toBeVisible();
  await page.getByRole('button', { name: 'P1: Mohawk Man' }).tap();
  await expect(page.getByRole('button', { name: 'P1: Spin Kicker' })).toBeVisible();
  await page.getByRole('button', { name: 'Vs CPU: Easy' }).tap();
  await expect(page.getByRole('button', { name: 'Vs CPU: Medium' })).toBeVisible();
  await expect(page.locator('.touch')).toBeHidden();
  await page.getByRole('button', { name: 'FIGHT!' }).tap();
  expect(await evs(page, 'mode()')).toBe('match');
  expect(await evs(page, 'state().fighters[0].id')).toBe('spin-kicker');
  await expect(page.locator('.touch')).toBeVisible();
  await expect(page.locator('.menu')).toBeHidden();
});

test('REVIEW FOCUS: the stick walks, buttons attack, and two fingers work at once', async ({ page }) => {
  const errors = await startFight(page, '?cpu=off&time=none');
  const { send } = await fingers(page);
  const stick = await center(page, '.stick-base');
  const x0 = await evs<number>(page, 'state().fighters[0].x');
  await send('touchStart', [{ ...stick, id: 1 }]);
  await send('touchMove', [{ x: stick.x + 45, y: stick.y, id: 1 }]);
  await page.waitForTimeout(400);
  expect(await evs<number>(page, 'state().fighters[0].x')).toBeGreaterThan(x0);
  // While the thumb still holds the stick, another finger taps Heavy Kick.
  const hk = await center(page, '.tbtn[data-id="HK"]');
  await send('touchStart', [{ x: stick.x + 45, y: stick.y, id: 1 }, { ...hk, id: 2 }]);
  await expect.poll(() => evs<string>(page, 'state().fighters[0].moveId'), { timeout: 1000 }).toBe('stand-hk');
  await send('touchEnd', []);
  await page.waitForTimeout(100);
  expect(await evs<number>(page, 'state().fighters[0].input.last.x')).toBe(0);
  expect(errors).toEqual([]);
});

test('a quarter-circle on the stick plus a punch throws a Karate Wave (Easy off)', async ({ page }) => {
  await startFight(page, '?cpu=off&time=none&easy=0');
  const moves = await watchP1Moves(page);
  const { send } = await fingers(page);
  const s = await center(page, '.stick-base');
  const lp = await center(page, '.tbtn[data-id="LP"]');
  await send('touchStart', [{ ...s, id: 1 }]);
  for (const [dx, dy] of [[0, 40], [28, 28], [40, 0]]) {
    await send('touchMove', [{ x: s.x + dx!, y: s.y + dy!, id: 1 }]);
    await page.waitForTimeout(40);
  }
  await send('touchStart', [{ x: s.x + 40, y: s.y, id: 1 }, { ...lp, id: 2 }]);
  await expect.poll(moves, { timeout: 2000 }).toContain('karate-wave-light');
  await send('touchEnd', []);
});

test('Easy mode: tapping Special throws a Karate Wave', async ({ page }) => {
  await startFight(page, '?cpu=off&time=none');
  const moves = await watchP1Moves(page);
  await page.locator('.tbtn[data-id="SPECIAL"]').tap();
  await expect.poll(moves, { timeout: 2000 }).toContain('karate-wave-medium');
});

test('REVIEW FOCUS: pause, resume, rematch-free quit back to the title', async ({ page }) => {
  await startFight(page, '?cpu=easy&time=none');
  await page.locator('.tpause').tap();
  await expect.poll(() => evs(page, 'mode()')).toBe('paused');
  const tick = await evs<number>(page, 'state().tick');
  await page.waitForTimeout(300);
  expect(await evs<number>(page, 'state().tick')).toBe(tick);
  await expect(page.locator('.touch')).toBeHidden();
  await page.getByRole('button', { name: 'Resume' }).tap();
  await expect.poll(() => evs(page, 'mode()')).toBe('match');
  await expect.poll(() => evs<number>(page, 'state().tick')).toBeGreaterThan(tick);
  await page.locator('.tpause').tap();
  await expect.poll(() => evs(page, 'mode()')).toBe('paused');
  await page.getByRole('button', { name: 'Quit to menu' }).tap();
  expect(await evs(page, 'mode()')).toBe('title');
  await expect(page.getByRole('button', { name: 'FIGHT!' })).toBeVisible();
});

test('the CPU fights back', async ({ page }) => {
  const errors = await startFight(page, '?cpu=hard&time=none');
  await expect.poll(() => evs<number>(page, 'state().fighters[0].health'), { timeout: 15000 }).toBeLessThan(1000);
  expect(errors).toEqual([]);
});

test('a short match ends with Rematch and Menu buttons', async ({ page }) => {
  await startFight(page, '?cpu=easy&time=2&rounds=1');
  await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.touch')).toBeHidden();
  await page.getByRole('button', { name: 'Rematch' }).tap();
  expect(await evs(page, 'state().phase')).toBe('intro');
  expect(await evs(page, 'state().round')).toBe(1);
});

test.describe('portrait', () => {
  test.use({ viewport: { width: 390, height: 664 } });
  test('the game sits at the top with the controls below it', async ({ page }) => {
    await startFight(page, '?cpu=easy&time=none');
    const canvas = (await page.locator('#game').boundingBox())!;
    expect(canvas.y).toBeLessThan(5);
    expect(canvas.width).toBeCloseTo(390, -1);
    for (const sel of ['.stick-base', '.tbtn[data-id="LP"]', '.tbtn[data-id="HK"]']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b.y).toBeGreaterThan(canvas.y + canvas.height);
      expect(b.y + b.height).toBeLessThanOrEqual(664);
    }
  });
});
