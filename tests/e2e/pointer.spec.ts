import { test, expect, type Page } from '@playwright/test';
import { AI_TIMEOUT, APP_URL, app, controlAiReplies, setPlayerType, waitForHumanTurnOrEnd } from './helpers.ts';

// The preview of where a piece would land: a ring around the column
// (.column.selected) and a disc above the board (.selected-marker).
function preview(page: Page) {
  return { ring: page.locator('.column.selected'), disc: page.locator('.selected-marker') };
}

async function expectPreviewOn(page: Page, col: number) {
  await expect(page.locator(`#board-col-${col}`)).toHaveClass(/selected/);
  await expect(preview(page).ring).toHaveCount(1);
  await expect(preview(page).disc).toHaveCount(1);
}

async function expectNoPreview(page: Page) {
  await expect(preview(page).ring).toHaveCount(0);
  await expect(preview(page).disc).toHaveCount(0);
}

test.describe('mouse', () => {
  test('hovering a column previews it; leaving the board hides it', async ({ page }) => {
    await page.goto(APP_URL);
    const { columns } = app(page);
    await expectNoPreview(page);
    await columns.nth(5).hover();
    await expectPreviewOn(page, 5);
    await columns.nth(1).hover();
    await expectPreviewOn(page, 1);
    await page.mouse.move(2, 2);
    await expectNoPreview(page);
  });

  test("a click drops there; afterwards no cursor is left showing, and the keyboard carries on from that column", async ({ page }) => {
    await page.goto(APP_URL);
    const { columns } = app(page);
    await columns.nth(5).click();
    await expect(page.locator('#board-col-5 .circle.p1')).toHaveCount(1);
    await page.mouse.move(2, 2);
    await waitForHumanTurnOrEnd(page);
    // The board has focus from the click, but that isn't keyboard use.
    await expect(app(page).board).toBeFocused();
    await expectNoPreview(page);
    // A key press shows the cursor, starting from the clicked column.
    await page.keyboard.press('ArrowLeft');
    await expectPreviewOn(page, 4);
  });

  test("no preview while it's the AI's turn", async ({ page }) => {
    // The AI's reply is held, so its turn lasts as long as the test needs.
    const ai = await controlAiReplies(page);
    await page.goto(APP_URL);
    const { columns, board, p2 } = app(page);
    await ai.hold();
    await columns.nth(3).click();
    await expect(board).toHaveAttribute('aria-disabled', 'true');
    await columns.nth(1).hover();
    // Give a preview time to appear if it were going to, then look.
    await page.waitForTimeout(300);
    const during = await page.evaluate(() => ({
      aiTurn: document.querySelector('[role=listbox]')?.getAttribute('aria-disabled'),
      ring: document.querySelectorAll('.column.selected').length,
      disc: document.querySelectorAll('.selected-marker').length,
    }));
    expect(during).toEqual({ aiTurn: 'true', ring: 0, disc: 0 });
    await expect(p2).toHaveCount(0);
    await ai.release();
    // When the turn comes back, the column under the mouse is previewed again.
    await expect(p2).toHaveCount(1, { timeout: AI_TIMEOUT });
    await waitForHumanTurnOrEnd(page);
    await expectPreviewOn(page, 1);
  });

  test('keyboard focus by Tab still shows the cursor at once', async ({ page }) => {
    await page.goto(APP_URL);
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      if (await app(page).board.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(app(page).board).toBeFocused();
    await expectPreviewOn(page, 3);
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });
  // Firefox can't emulate touch; WebKit and Chromium can tap, and Chromium can drag.
  test.skip(({ browserName }) => browserName === 'firefox', 'no touch emulation in Firefox');

  /** Centre of a column, and the board's top and bottom, in page coordinates. */
  async function geometry(page: Page, col: number) {
    const column = await page.locator(`#board-col-${col}`).boundingBox();
    const board = await app(page).board.boundingBox();
    return { x: column!.x + column!.width / 2, y: column!.y + column!.height / 2, top: board!.y, bottom: board!.y + board!.height };
  }

  async function touch(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: string, points: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) });
    return {
      down: (x: number, y: number) => send('touchStart', [{ x, y }]),
      move: (x: number, y: number) => send('touchMove', [{ x, y }]),
      up: () => send('touchEnd', []),
    };
  }

  test('a quick tap drops one piece, and leaves no cursor showing', async ({ page }) => {
    await page.goto(APP_URL);
    const { p1, p2 } = app(page);
    const { x, y } = await geometry(page, 2);
    await page.touchscreen.tap(x, y);
    await expect(page.locator('#board-col-2 .circle.p1')).toHaveCount(1);
    await expect(p2).toHaveCount(1, { timeout: AI_TIMEOUT });
    await waitForHumanTurnOrEnd(page);
    // Exactly one piece each: the click browsers send after a tap didn't drop a second one.
    await expect(p1).toHaveCount(1);
    await expectNoPreview(page);
  });

  test('press, slide and release: the preview follows the finger and the piece lands where it ends', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'drags are sent through the Chromium DevTools protocol');
    await page.goto(APP_URL);
    const finger = await touch(page);
    const start = await geometry(page, 1);
    const end = await geometry(page, 5);
    await finger.down(start.x, start.y);
    await expectPreviewOn(page, 1);
    await finger.move((start.x + end.x) / 2, start.y);
    await finger.move(end.x, end.y);
    await expectPreviewOn(page, 5);
    await expect(app(page).p1).toHaveCount(0);
    await finger.up();
    await expect(page.locator('#board-col-5 .circle.p1')).toHaveCount(1);
    await expect(app(page).p1).toHaveCount(1);
  });

  test('dragging well above the board cancels; coming back aims again', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'drags are sent through the Chromium DevTools protocol');
    await page.goto(APP_URL);
    const finger = await touch(page);
    const col3 = await geometry(page, 3);
    await finger.down(col3.x, col3.y);
    await expectPreviewOn(page, 3);
    await finger.move(col3.x, col3.top - 120);
    await expectNoPreview(page);
    await finger.up();
    await page.waitForTimeout(300);
    await expect(app(page).p1).toHaveCount(0);

    // Off the bottom, back onto the board, then release: that drops.
    const col4 = await geometry(page, 4);
    await finger.down(col4.x, col4.y);
    await finger.move(col4.x, col4.bottom + 150);
    await expectNoPreview(page);
    await finger.move(col4.x, col4.y);
    await expectPreviewOn(page, 4);
    await finger.up();
    await expect(page.locator('#board-col-4 .circle.p1')).toHaveCount(1);
  });

  test('a full column shows no preview, and releasing over it does nothing', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'drags are sent through the Chromium DevTools protocol');
    await page.goto(APP_URL);
    await setPlayerType(page, 'Player Two', 'Human');
    await page.keyboard.press('Escape');
    const { x, y } = await geometry(page, 0);
    for (let i = 0; i < 6; i++) await page.touchscreen.tap(x, y);
    await expect(page.locator('#board-col-0 .circle.p1, #board-col-0 .circle.p2')).toHaveCount(6);
    const finger = await touch(page);
    await finger.down(x, y);
    await expectNoPreview(page);
    await finger.up();
    await page.waitForTimeout(300);
    await expect(page.locator('.circle.p1, .circle.p2')).toHaveCount(6);
  });

  test("touches that start on the board don't scroll the page", async ({ page }) => {
    await page.goto(APP_URL);
    await expect(app(page).board).toHaveCSS('touch-action', 'none');
  });
});

test.describe('AI moves first', () => {
  // Player One is the AI and Player Two a human, so the game waits for Start. Until then nobody may
  // play: before December 2026 the board accepted a click, a key or a hover
  // preview, which placed the AI's first piece for it.
  test('the board waits for Start: no preview, clicks and keys do nothing, no hint', async ({ page }) => {
    await page.goto(APP_URL);
    const { board, columns, p1, p2, hint, restart } = app(page);
    await setPlayerType(page, 'Player One', 'AI');
    await setPlayerType(page, 'Player Two', 'Human');
    await expect(restart).toHaveText('Start');
    await expect(board).toHaveAttribute('aria-disabled', 'true');
    await expect(hint).toBeDisabled();

    await columns.nth(2).hover();
    await page.waitForTimeout(300);
    await expectNoPreview(page);
    await columns.nth(2).click();
    await board.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    await expect(p1).toHaveCount(0);
    await expect(p2).toHaveCount(0);

    // Start: the AI opens, and then the human can play.
    await restart.click();
    await expect(p1).toHaveCount(1, { timeout: AI_TIMEOUT });
    await expect(board).not.toHaveAttribute('aria-disabled', 'true');
    await columns.nth(2).click();
    await expect(p2).toHaveCount(1);
  });
});
