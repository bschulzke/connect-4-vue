import { test, expect, type Frame, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { AI_TIMEOUT, APP_URL, app, appFrame, controlAiReplies, harnessUrl, setPlayerType } from './helpers.ts';

// The game review: offered after a game a human lost (or drew), never forced.
//
// Two humans play the bottom-row trick: Player One starts in the centre and
// builds left along the bottom row, Player Two stacks on the centre twice, so
// Player One gets an open three and wins. The review is of Player Two, the
// loser; its pivot is Player Two's second move (column 4), and blocking an end
// (column 2 or 5) would have avoided the quick loss.

const TRICK = [3, 3, 2, 3, 1, 0, 4]; // column indexes; players count from 1

async function playTrick(page: Page | Frame) {
  const { columns, p1, p2 } = app(page);
  await setPlayerType(page, 'Player Two', 'Human');
  // In the compact layout the players are in the settings sheet.
  const sheet = page.getByRole('dialog', { name: 'Settings' });
  if (await sheet.isVisible()) await sheet.getByRole('button', { name: /close|done/i }).first().click();
  for (const [i, col] of TRICK.entries()) {
    await columns.nth(col).click();
    await expect(i % 2 === 0 ? p1 : p2).toHaveCount(Math.floor(i / 2) + 1);
  }
  await expect(app(page).victory).toHaveText('Player One wins!');
}

function review(page: Page | Frame) {
  return {
    button: page.getByRole('button', { name: 'Review', exact: true }),
    back: page.getByRole('button', { name: 'Back', exact: true }),
    next: page.getByRole('button', { name: 'Next', exact: true }),
    done: page.getByRole('button', { name: 'Done', exact: true }),
    title: page.locator('.review-title'),
    text: page.locator('.review-text'),
  };
}

test('after a loss, a review shows the deciding move, the way out and the forced line', async ({ page }) => {
  await page.goto(APP_URL);
  await playTrick(page);
  const r = review(page);
  const { board, p1, p2, restart, announcer } = app(page);

  // Offered, not forced: the game's end is shown as before, with Restart ready.
  await expect(r.button).toBeVisible({ timeout: AI_TIMEOUT });
  await expect(restart).toBeEnabled();
  await expect(r.title).toHaveCount(0);

  await r.button.click();
  await expect(r.title).toHaveText(/^Review · 1 of 5$/);
  await expect(r.text).toHaveText('Move 4: Player Two played column 4. Column 5 or 2 would have avoided losing quickly.');
  await expect(announcer).toContainText('Move 4: Player Two played column 4');
  // The position before the move: three pieces, the move played and the better ones marked.
  await expect(p1).toHaveCount(2);
  await expect(p2).toHaveCount(1);
  await expect(page.locator('#board-col-3')).toHaveClass(/review-played/);
  await expect(page.locator('#board-col-4')).toHaveClass(/review-better/);
  await expect(page.locator('#board-col-1')).toHaveClass(/review-better/);
  // A tick under each better column and a cross under the one played, below the column numbers.
  await expect(page.locator('.review-marker-better')).toHaveCount(2);
  await expect(page.locator('.review-marker-played')).toHaveCount(1);
  await expect(page.locator('.column-markers-bottom .column-marker').nth(3).locator('.review-marker-played')).toBeVisible();
  await expect(page.locator('.column-number').nth(4)).toBeVisible();
  await expect(page.locator('.column-number').nth(4)).toHaveText('5');
  await expect(page.locator('#board-col-4')).toHaveAttribute('aria-label', /better move/);
  // Nobody can play on the review board, and the players can't be changed.
  await expect(board).toHaveAttribute('aria-disabled', 'true');
  await expect(r.back).toBeDisabled();
  await expect(r.next).toBeFocused();

  await r.next.click();
  await expect(r.text).toHaveText('After column 4, Player One wins in 2 moves, whatever Player Two plays.');
  await expect(p2).toHaveCount(2);
  await r.next.click();
  await expect(r.text).toHaveText('Player One: column 5.');
  await r.next.click();
  await expect(r.text).toHaveText('Player Two: column 2.');
  await r.next.click();
  await expect(r.text).toHaveText('Player One wins with column 6.');
  await expect(r.next).toBeDisabled();
  await expect(r.done).toBeFocused();
  await r.back.click();
  await expect(r.text).toHaveText('Player Two: column 2.');

  // Escape leaves the review: the finished game is back, and Review is still on offer.
  await page.keyboard.press('Escape');
  await expect(r.title).toHaveCount(0);
  await expect(app(page).victory).toHaveText('Player One wins!');
  await expect(p1).toHaveCount(4);
  await expect(p2).toHaveCount(3);
  await expect(r.button).toBeFocused();

  // Done leaves it too, and Restart clears the offer.
  await r.button.click();
  await r.done.click();
  await expect(r.title).toHaveCount(0);
  await restart.click();
  await expect(r.button).toHaveCount(0);
  await expect(app(page).hint).toBeVisible();
  await expect(p1).toHaveCount(0);
});

test('restarting before the review is ready drops it: nothing waits on the review', async ({ page }) => {
  // Hold the review worker's reply until after the restart.
  const ai = await controlAiReplies(page);
  await page.goto(APP_URL);
  await ai.hold();
  await playTrick(page);
  await app(page).restart.click();
  await ai.release();
  await page.waitForTimeout(500);
  await expect(review(page).button).toHaveCount(0);
  await expect(app(page).p1).toHaveCount(0);
});

test('the review also runs in an iframe sandboxed with allow-scripts alone', async ({ page }) => {
  // Its worker starts from a blob: URL, like the AI's, so it works where the
  // page's origin is opaque (the portfolio embeds the game this way).
  await page.goto(harnessUrl({ sandbox: 'allow-scripts', cors: true, width: 900, height: 800 }));
  const frame = await appFrame(page);
  await playTrick(frame);
  await review(frame).button.click({ timeout: AI_TIMEOUT });
  await expect(review(frame).text).toHaveText(/^Move 4: Player Two played column 4\./);
});

for (const theme of ['classic', 'minimal', 'arcade'] as const) {
  test(`review mode passes axe and fits (${theme})`, async ({ page }) => {
    await page.goto(`${APP_URL}?theme=${theme}`);
    await playTrick(page);
    await review(page).button.click({ timeout: AI_TIMEOUT });
    await expect(review(page).title).toBeVisible();
    // Every theme numbers the columns during a review.
    for (let c = 0; c < 7; c++) await expect(page.locator('.column-number').nth(c)).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    const width = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(width).toBeLessThanOrEqual(0);
  });

  for (const [width, height] of [
    [390, 664],
    [844, 390],
  ]) {
    test(`review mode fits one screen at ${width}x${height} (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`${APP_URL}?theme=${theme}`);
      await playTrick(page);
      await review(page).button.click({ timeout: AI_TIMEOUT });
      await expect(review(page).title).toBeVisible();
      const size = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(size.scrollHeight).toBeLessThanOrEqual(height);
      expect(size.scrollWidth).toBeLessThanOrEqual(width);
      for (const button of [review(page).back, review(page).next, review(page).done]) {
        const box = await button.boundingBox();
        expect(box!.y + box!.height).toBeLessThanOrEqual(height + 0.5);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 0.5);
      }
      const text = await review(page).text.boundingBox();
      expect(text!.y).toBeGreaterThanOrEqual(0);
    });
  }
}
