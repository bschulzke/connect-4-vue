import { test, expect, type Frame, type Page } from '@playwright/test';
import { AI_TIMEOUT, APP_URL, app, appFrame, harnessUrl, waitForHumanTurnOrEnd } from './helpers.ts';

// Writes docs/screenshots/. Opt-in (npm run e2e:screenshots), so a normal
// e2e run skips this file and doesn't rewrite the committed images.
test.skip(process.env.npm_lifecycle_event !== 'e2e:screenshots', 'run with npm run e2e:screenshots');
test.skip(({ browserName }) => browserName !== 'chromium', 'screenshots come from Chromium only');

/** A few moves, a hint, and the board focused, so the markings are on show. */
async function midGame(page: Page, scope: Page | Frame) {
  const { board, hint, announcer } = app(scope);
  await board.focus();
  for (const key of ['Enter', 'ArrowLeft', 'Enter']) {
    await page.keyboard.press(key);
    if (key === 'Enter') await waitForHumanTurnOrEnd(scope);
  }
  await hint.click();
  await expect(announcer).toHaveText(/^Hint/, { timeout: AI_TIMEOUT });
  await board.focus();
}

for (const [width, height] of [
  [390, 844],
  [1280, 800],
]) {
  test(`full page ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(APP_URL);
    await page.screenshot({ path: `docs/screenshots/full-${width}-start.png`, fullPage: true });
    await midGame(page, page);
    await page.screenshot({ path: `docs/screenshots/full-${width}-mid-game.png`, fullPage: true });
  });
}

for (const [width, height] of [
  [390, 600],
  [1280, 720],
]) {
  test(`iframe ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin', width, height }));
    const frame = await appFrame(page);
    await expect(app(frame).board).toBeVisible();
    await page.screenshot({ path: `docs/screenshots/iframe-${width}x${height}-start.png` });
    await midGame(page, frame);
    await page.screenshot({ path: `docs/screenshots/iframe-${width}x${height}-mid-game.png` });
  });
}

test('dark mode and colour picker', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(APP_URL);
  await midGame(page, page);
  await page.screenshot({ path: 'docs/screenshots/full-1280-dark-mid-game.png' });
  await page.getByRole('button', { name: "Change Player Two's colour" }).click();
  await page.getByRole('button', { name: 'Seafoam' }).click();
  await page.screenshot({ path: 'docs/screenshots/full-1280-dark-colour-picker.png' });
});
