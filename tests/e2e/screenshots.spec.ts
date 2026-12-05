import { test, expect, type Frame, type Page } from '@playwright/test';
import { AI_TIMEOUT, APP_URL, app, appFrame, harnessUrl, waitForHumanTurnOrEnd } from './helpers.ts';

// Writes docs/screenshots/. Opt-in (npm run e2e:screenshots), so a normal
// e2e run skips this file and doesn't rewrite the committed images.
test.skip(process.env.npm_lifecycle_event !== 'e2e:screenshots', 'run with npm run e2e:screenshots');
test.skip(({ browserName }) => browserName !== 'chromium', 'screenshots come from Chromium only');

const THEMES = ['classic', 'minimal', 'arcade'] as const;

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
  // Back to the board by keyboard, so its cursor shows (a click wouldn't show it).
  await board.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
}

for (const theme of THEMES) {
  for (const [width, height] of [
    [390, 664], // iPhone Safari's visible area with its toolbars
    [1280, 800],
  ]) {
    test(`${theme} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${APP_URL}?theme=${theme}`);
      await midGame(page, page);
      await page.screenshot({ path: `docs/screenshots/${theme}-${width}-mid-game.png`, fullPage: true });
    });
  }
}

for (const theme of THEMES) {
  test(`${theme} settings sheet`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto(`${APP_URL}?theme=${theme}`);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.screenshot({ path: `docs/screenshots/${theme}-390-settings.png` });
  });
}

test('classic phone landscape', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(APP_URL);
  await midGame(page, page);
  await page.screenshot({ path: 'docs/screenshots/classic-844x390-landscape.png' });
});

for (const theme of ['classic', 'minimal'] as const) {
  test(`${theme} dark`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${APP_URL}?theme=${theme}`);
    await midGame(page, page);
    await page.screenshot({ path: `docs/screenshots/${theme}-1280-dark-mid-game.png` });
  });
}

test('classic start and colour picker', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(APP_URL);
  await page.screenshot({ path: 'docs/screenshots/classic-1280-start.png' });
  await page.getByRole('button', { name: "Change Player Two's colour" }).click();
  await page.getByRole('button', { name: 'Seafoam' }).click();
  await page.screenshot({ path: 'docs/screenshots/classic-1280-colour-picker.png' });
});

for (const [width, height] of [
  [390, 600],
  [1280, 720],
]) {
  test(`iframe ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin', width, height }));
    const frame = await appFrame(page);
    await expect(app(frame).board).toBeVisible();
    await midGame(page, frame);
    await page.screenshot({ path: `docs/screenshots/iframe-${width}x${height}-mid-game.png` });
  });
}
