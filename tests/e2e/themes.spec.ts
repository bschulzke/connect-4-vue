import { test, expect, type Page } from '@playwright/test';
import { AI_TIMEOUT, APP_URL, app, appFrame, harnessUrl, waitForHumanTurnOrEnd } from './helpers.ts';

const THEMES = [
  ['classic', 'Classic'],
  ['minimal', 'Minimalist'],
  ['arcade', 'Arcade'],
] as const;

function themeRadio(page: Page, label: string) {
  return page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: label, exact: true });
}

async function currentTheme(page: Page) {
  return page.evaluate(() => document.documentElement.dataset.theme);
}

/** One move by mouse and the AI's reply, so both players have a piece. */
async function moveAndReply(page: Page) {
  const { columns, p2 } = app(page);
  await columns.nth(3).click();
  await expect(p2).toHaveCount(1, { timeout: AI_TIMEOUT });
  await waitForHumanTurnOrEnd(page);
}

test('Classic by default; a chosen theme is remembered, and ?theme= wins', async ({ page }) => {
  await page.goto(APP_URL);
  expect(await currentTheme(page)).toBe('classic');
  await expect(themeRadio(page, 'Classic')).toBeChecked();

  await themeRadio(page, 'Arcade').check();
  expect(await currentTheme(page)).toBe('arcade');
  await expect(page.locator('.app')).toHaveClass(/theme-arcade/);
  // The page around the app follows the theme too.
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(13, 15, 30)');

  await page.reload();
  expect(await currentTheme(page)).toBe('arcade');

  await page.goto(`${APP_URL}?theme=minimal`);
  expect(await currentTheme(page)).toBe('minimal');
  await expect(themeRadio(page, 'Minimalist')).toBeChecked();
  await page.goto(APP_URL);
  expect(await currentTheme(page)).toBe('minimal');
});

test('an unknown ?theme= is ignored', async ({ page }) => {
  await page.goto(`${APP_URL}?theme=neon`);
  expect(await currentTheme(page)).toBe('classic');
});

test('the theme switcher works by keyboard', async ({ page }) => {
  await page.goto(APP_URL);
  await themeRadio(page, 'Classic').focus();
  await page.keyboard.press('ArrowRight');
  await expect(themeRadio(page, 'Minimalist')).toBeChecked();
  expect(await currentTheme(page)).toBe('minimal');
  await page.keyboard.press('ArrowRight');
  expect(await currentTheme(page)).toBe('arcade');
});

test('switching theme mid-game keeps the game going', async ({ page }) => {
  await page.goto(APP_URL);
  const { columns, p1, p2, board } = app(page);
  await moveAndReply(page);
  await themeRadio(page, 'Minimalist').check();
  await expect(p1).toHaveCount(1);
  await expect(p2).toHaveCount(1);
  await expect(board).toHaveAttribute('aria-disabled', 'false');
  await columns.nth(0).click();
  await expect(p1).toHaveCount(2);
  await expect(p2).toHaveCount(2, { timeout: AI_TIMEOUT });
});

for (const [theme, label] of THEMES) {
  test(`players' pieces differ without colour (${label})`, async ({ page }) => {
    await page.goto(`${APP_URL}?theme=${theme}`);
    await moveAndReply(page);
    // Each piece's marking: its pattern, plus any shape drawn over it.
    const marking = (selector: string) => page.locator(selector).first().evaluate((el) => {
      const own = getComputedStyle(el);
      const before = getComputedStyle(el, '::before');
      return `${own.backgroundImage} | ${before.content} ${before.transform}`;
    });
    const one = await marking('.circle.p1');
    const two = await marking('.circle.p2');
    expect(one).not.toBe(two);
    // At least one of them carries a marking (not just a plain disc each).
    expect(`${one}${two}`).toMatch(/gradient|matrix/);
  });
}

test('piece colours are chosen per theme', async ({ page }) => {
  await page.goto(APP_URL);
  const tile = page.getByRole('button', { name: "Change Player Two's colour" });
  await expect(tile).toHaveCSS('background-color', 'rgb(245, 197, 24)'); // Classic yellow

  await themeRadio(page, 'Arcade').check();
  await tile.click();
  const dialog = page.getByRole('dialog', { name: "Player Two's colour" });
  // Arcade's own palette: Player One has Cyan, so it isn't offered.
  await expect(dialog.getByRole('button', { name: 'Pink' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Cyan' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Yellow' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Lime' }).click();
  await page.keyboard.press('Escape');
  await expect(tile).toHaveCSS('background-color', 'rgb(198, 255, 77)');

  await themeRadio(page, 'Classic').check();
  await expect(tile).toHaveCSS('background-color', 'rgb(245, 197, 24)');
  await themeRadio(page, 'Arcade').check();
  await expect(tile).toHaveCSS('background-color', 'rgb(198, 255, 77)');
});

test('themes switch in an iframe with no storage (sandbox="allow-scripts")', async ({ page }) => {
  await page.goto(harnessUrl({ sandbox: 'allow-scripts', cors: true, width: 390, height: 600 }));
  const frame = await appFrame(page);
  await expect(app(frame).board).toBeVisible();
  await frame.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Arcade' }).check();
  expect(await frame.evaluate(() => document.documentElement.dataset.theme)).toBe('arcade');
});
