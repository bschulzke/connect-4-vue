import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { APP_URL, app, setPlayerType, waitForHumanTurnOrEnd } from './helpers.ts';

// Phones and short screens: everything on one screen, settings in a sheet.

const THEMES = ['classic', 'minimal', 'arcade'] as const;

function settingsButton(page: Page) {
  return page.getByRole('button', { name: 'Settings', exact: true });
}
function sheet(page: Page) {
  return page.getByRole('dialog', { name: 'Settings' });
}

async function expectInViewport(page: Page, name: string, box: { x: number; y: number; width: number; height: number } | null) {
  const viewport = page.viewportSize()!;
  expect(box, name).not.toBeNull();
  expect(box!.y, `${name} top`).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height, `${name} bottom`).toBeLessThanOrEqual(viewport.height + 0.5);
  expect(box!.x, `${name} left`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${name} right`).toBeLessThanOrEqual(viewport.width + 0.5);
}

for (const theme of THEMES) {
  for (const [width, height] of [
    [390, 664], // iPhone Safari with its toolbars showing
    [390, 844],
    [360, 640],
    [844, 390], // phone turned sideways
    [667, 375],
  ]) {
    test(`everything fits one screen at ${width}x${height} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${APP_URL}?theme=${theme}`);
      const { board, restart, hint } = app(page);
      const size = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(size.scrollHeight).toBeLessThanOrEqual(height);
      expect(size.scrollWidth).toBeLessThanOrEqual(width);
      await expectInViewport(page, 'board', await board.boundingBox());
      await expectInViewport(page, 'settings', await settingsButton(page).boundingBox());
      await expectInViewport(page, 'restart', await restart.boundingBox());
      await expectInViewport(page, 'hint', await hint.boundingBox());
      // Columns stay big enough to hit with a finger (WCAG's minimum target is 24 px).
      const column = await page.locator('.column').first().boundingBox();
      expect(column!.width).toBeGreaterThanOrEqual(34);
    });
  }
}

// iPhone Safari's toolbars can't be emulated here: there, 100vh is taller than
// the visible screen and iOS 26 can add phantom space. These pin the pieces of
// the fix instead.
test('the app is the measured screen height, with no 100vh minimum', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(APP_URL);
  const sizes = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('.app')!;
    return {
      app: el.getBoundingClientRect().height,
      screen: document.documentElement.clientHeight,
      minHeight: getComputedStyle(el).minHeight,
      fits: document.documentElement.classList.contains('compact-fits'),
    };
  });
  expect(sizes).toEqual({ app: 664, screen: 664, minHeight: '0px', fits: true });
});

test('when it fits, the page cannot scroll, even if something adds height below the app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(APP_URL);
  const scrolled = await page.evaluate(() => {
    const extra = document.createElement('div');
    extra.style.height = '600px';
    document.body.append(extra);
    window.scrollTo(0, 500);
    document.documentElement.scrollTop = 500;
    return { windowY: window.scrollY, rootY: document.documentElement.scrollTop };
  });
  expect(scrolled).toEqual({ windowY: 0, rootY: 0 });
  await expect(app(page).restart).toBeInViewport();
});

test('wide screens never lock scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(APP_URL);
  expect(await page.evaluate(() => document.documentElement.classList.contains('compact-fits'))).toBe(false);
});

test('a window too small for the board scrolls rather than cutting anything off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto(APP_URL);
  const { restart } = app(page);
  expect(await page.evaluate(() => document.documentElement.classList.contains('compact-fits'))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(400);
  await restart.scrollIntoViewIfNeeded();
  await expect(restart).toBeInViewport();
});

test('wide screens keep the side panels and have no Settings button', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(APP_URL);
  await expect(settingsButton(page)).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Player One', exact: true })).toBeVisible();
});

test.describe('settings sheet', () => {
  test.use({ viewport: { width: 390, height: 664 } });

  test('opens from Settings with focus inside; Escape closes and returns focus', async ({ page }) => {
    await page.goto(APP_URL);
    await settingsButton(page).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(settingsButton(page)).toBeFocused();
  });

  test('opens from a player chip, and the close button returns focus to it', async ({ page }) => {
    await page.goto(APP_URL);
    const chip = page.getByRole('button', { name: /^AI · Level 1\W+Player Two\W+Open settings$/ });
    await chip.click();
    await expect(sheet(page)).toBeVisible();
    await page.getByRole('button', { name: 'Close settings' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(chip).toBeFocused();
  });

  test('Tab stays inside the sheet', async ({ page }) => {
    await page.goto(APP_URL);
    await settingsButton(page).click();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    }
  });

  test('clicking outside the sheet closes it', async ({ page }) => {
    await page.goto(APP_URL);
    await settingsButton(page).click();
    await page.mouse.click(195, 10);
    await expect(sheet(page)).toHaveCount(0);
  });

  test('theme, players and colours change from the sheet', async ({ page }) => {
    await page.goto(APP_URL);
    await settingsButton(page).click();
    await sheet(page).getByRole('radio', { name: 'Arcade' }).check();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('arcade');
    await setPlayerType(page, 'Player Two', 'Human');
    const colours = sheet(page).getByRole('group', { name: "Player Two's colour" });
    // Player One's colour isn't offered to Player Two.
    await expect(colours.getByRole('button', { name: 'Cyan' })).toHaveCount(0);
    await colours.getByRole('button', { name: 'Lime' }).click();
    await expect(colours.getByRole('button', { name: 'Lime' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    // The chips reflect the change: two humans, Player Two in lime.
    await expect(page.getByRole('button', { name: /^Player Two\W+Human\W+Open settings$/ })).toBeVisible();
    await expect(page.locator('.player-chip-2 .chip-piece')).toHaveCSS('background-color', 'rgb(198, 255, 77)');
  });

  test('players are locked during a game, with a note; the theme is not', async ({ page }) => {
    await page.goto(APP_URL);
    await app(page).columns.nth(3).click();
    await waitForHumanTurnOrEnd(page);
    await settingsButton(page).click();
    await expect(sheet(page).getByText('Locked during a game')).toBeVisible();
    await expect(sheet(page).getByRole('radiogroup', { name: 'Player Two', exact: true }).getByRole('radio', { name: 'Human' })).toBeDisabled();
    await expect(sheet(page).getByRole('radio', { name: 'Minimalist' })).toBeEnabled();
  });

  for (const theme of THEMES) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`axe: no serious or critical violations, sheet closed and open (${theme}, ${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(`${APP_URL}?theme=${theme}`);
        const violations: string[] = [];
        const scan = async (state: string) => {
          const results = await new AxeBuilder({ page }).analyze();
          violations.push(...results.violations
            .filter((v) => v.impact === 'serious' || v.impact === 'critical')
            .map((v) => `${state}: ${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`));
        };
        await scan('game');
        await settingsButton(page).click();
        await scan('settings open');
        expect(violations).toEqual([]);
      });
    }
  }
});
