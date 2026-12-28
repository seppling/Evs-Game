import { expect, test } from '@playwright/test';

test('boots, starts a match, moves P1, finishes a timed round, no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?time=3');
  expect(await page.evaluate(() => (window as any).__evs.mode())).toBe('title');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state()?.phase), { timeout: 5000 }).toBe('fight');
  const x0 = await page.evaluate(() => (window as any).__evs.state().fighters[0].x);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyD');
  expect(await page.evaluate(() => (window as any).__evs.state().fighters[0].x)).toBeGreaterThan(x0);
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state().roundsPlayed), { timeout: 10000 }).toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('a keyboard quarter-circle + punch throws a Karate Wave', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?time=none');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state()?.phase), { timeout: 5000 }).toBe('fight');
  await page.keyboard.down('KeyS'); await page.waitForTimeout(40);
  await page.keyboard.down('KeyD'); await page.waitForTimeout(40);
  await page.keyboard.up('KeyS'); await page.waitForTimeout(40);
  await page.keyboard.press('KeyU'); await page.keyboard.up('KeyD');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state().projectiles.length), { timeout: 2000 }).toBe(1);
  expect(errors).toEqual([]);
});

test('Mohawk Man loads his sprite art; a fighter without art keeps the placeholder', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?p1=mohawk-man&p2=spin-kicker');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.art()), { timeout: 5000 }).toEqual([true, false]);
  expect(errors).toEqual([]);
});

test('P2 attacks with the six-key block (no number pad needed)', async ({ page }) => {
  await page.goto('/?time=none');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state()?.phase), { timeout: 5000 }).toBe('fight');
  for (const [key, move] of [['Insert', 'stand-lp'], ['PageUp', 'stand-hp'], ['End', 'stand-mk'], ['PageDown', 'stand-hk']] as const) {
    await expect.poll(() => page.evaluate(() => (window as any).__evs.state().fighters[1].action), { timeout: 3000 }).toBe('idle');
    await page.keyboard.press(key);
    await expect.poll(() => page.evaluate(() => (window as any).__evs.state().fighters[1].moveId), { timeout: 1000 }).toBe(move);
  }
});

test('walking up to the opponent and pressing H throws them', async ({ page }) => {
  await page.goto('/?time=none');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state()?.phase), { timeout: 5000 }).toBe('fight');
  await page.keyboard.down('KeyD');
  await expect.poll(async () => page.evaluate(() => {
    const [a, b] = (window as any).__evs.state().fighters;
    return Math.abs(b.x - a.x) / 100;
  }), { timeout: 5000 }).toBeLessThan(100);
  await page.keyboard.press('KeyH');
  await page.keyboard.up('KeyD');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.state().fighters[1].action), { timeout: 2000 }).toBe('thrown');
});

test('the default match is Mohawk Man against Legament on Diner Street, all drawn with their art', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const street = page.waitForResponse(/stages\/diner-street\/street\.webp$/);
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => (window as any).__evs.art()), { timeout: 5000 }).toEqual([true, true]);
  expect((await street).ok()).toBe(true);
  expect(errors).toEqual([]);
});
