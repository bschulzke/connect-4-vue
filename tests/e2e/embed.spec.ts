import { test, expect, type Frame, type Page } from '@playwright/test';
import {
  AI_TIMEOUT,
  APP_URL,
  app,
  appFrame,
  foreignRequests,
  harnessUrl,
  playKeyboardGame,
  recordRequests,
  setPlayerType,
  waitForHumanTurnOrEnd,
} from './helpers.ts';

/** A move, the AI's reply and a hint, by mouse. */
async function moveReplyHint(frame: Frame) {
  const { columns, p1, p2, hint, announcer } = app(frame);
  await columns.nth(2).click();
  await expect(p1).toHaveCount(1);
  await expect(p2).toHaveCount(1, { timeout: AI_TIMEOUT });
  await waitForHumanTurnOrEnd(frame);
  await hint.click();
  await expect(announcer).toHaveText(/^Hint: column [1-7]$/, { timeout: AI_TIMEOUT });
  await expect(frame.locator('.column.hint')).toHaveCount(1);
}

const THEME_LABEL: Record<string, string> = { classic: 'Classic', minimal: 'Minimalist', arcade: 'Arcade' };

async function hasHorizontalOverflow(scope: Page | Frame): Promise<{ scrollWidth: number; clientWidth: number }> {
  return scope.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}

test.describe('sandboxed iframe', () => {
  test('works with sandbox="allow-scripts allow-same-origin"', async ({ page }) => {
    const urls = recordRequests(page);
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin' }));
    const frame = await appFrame(page);
    await moveReplyHint(frame);
    expect(foreignRequests(urls)).toEqual([]);
  });

  // An opaque origin: the page's module script and stylesheet are fetched
  // with CORS, so the server must send Access-Control-Allow-Origin (GitHub
  // Pages sends "*"). The AI worker is inlined, so it starts here too.
  test('works with sandbox="allow-scripts" when the server sends CORS headers', async ({ page }) => {
    const urls = recordRequests(page);
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto(harnessUrl({ sandbox: 'allow-scripts', cors: true }));
    const frame = await appFrame(page);
    await moveReplyHint(frame);
    expect(foreignRequests(urls)).toEqual([]);
  });

  test('does not load with sandbox="allow-scripts" when the server sends no CORS headers', async ({ page }) => {
    const blocked: string[] = [];
    page.on('requestfailed', (request) => blocked.push(new URL(request.url()).pathname));
    page.on('console', (message) => {
      if (/CORS|Cross-Origin/i.test(message.text())) blocked.push(message.text());
    });
    await page.goto(harnessUrl({ sandbox: 'allow-scripts', cors: false }));
    const frame = await appFrame(page);
    await page.waitForTimeout(1500);
    // Pinned as a known limitation of the host, not the app: see the PR.
    await expect(app(frame).board).toHaveCount(0);
    expect(blocked.length).toBeGreaterThan(0);
  });

  test('a keyboard-only game works in the iframe', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin' }));
    const frame = await appFrame(page);
    const { board, announcer } = app(frame);
    // Tab from the host page into the frame and on to the board.
    for (let i = 0; i < 25 && !(await board.evaluate((el) => el === document.activeElement && document.hasFocus())); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(board).toBeFocused();
    const result = await playKeyboardGame(page, frame);
    await expect(announcer).toContainText(result);
  });

  test('the GitHub link needs allow-popups to open its tab', async ({ page, context }) => {
    // Stand in for github.com so the test makes no outside requests.
    await context.route('https://github.com/**', (route) => route.fulfill({ body: 'stub', contentType: 'text/plain' }));

    await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin', width: 1280, height: 720 }));
    let frame = await appFrame(page);
    let popups = 0;
    context.on('page', () => popups++);
    await app(frame).github.click();
    await page.waitForTimeout(1000);
    // Without allow-popups the click does nothing: no tab, and the frame stays put.
    expect(popups).toBe(0);
    expect(frame.url()).toContain('/connect-4-vue/');

    await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin allow-popups', width: 1280, height: 720 }));
    frame = await appFrame(page);
    const [popup] = await Promise.all([context.waitForEvent('page'), app(frame).github.click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe('https://github.com/bschulzke/connect-4-vue');
  });
});

test.describe('no horizontal scrolling', () => {
  for (const theme of ['classic', 'minimal', 'arcade'])
  for (const [width, height] of [
    [390, 844],
    [390, 600],
    // Around the widths where the layouts change (900 px Minimalist, 1100 px Classic and Arcade).
    [900, 700],
    [1100, 900],
    [1280, 800],
    [1280, 600],
  ]) {
    test(`full page at ${width}x${height} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${APP_URL}?theme=${theme}`);
      await expect(app(page).board).toBeVisible();
      const { scrollWidth, clientWidth } = await hasHorizontalOverflow(page);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      // Both players' AI controls showing is the widest the options row gets.
      await setPlayerType(page, 'Player One', 'AI');
      const after = await hasHorizontalOverflow(page);
      expect(after.scrollWidth).toBeLessThanOrEqual(after.clientWidth);
    });

    test(`iframe at ${width}x${height} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(harnessUrl({ sandbox: 'allow-scripts allow-same-origin', width, height }));
      const frame = await appFrame(page);
      await expect(app(frame).board).toBeVisible();
      await frame.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: THEME_LABEL[theme] }).check();
      await setPlayerType(frame, 'Player One', 'AI');
      const { scrollWidth, clientWidth } = await hasHorizontalOverflow(frame);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      // The board itself fits in the frame's width.
      const box = await app(frame).board.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    });
  }
});
