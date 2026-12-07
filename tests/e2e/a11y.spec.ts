import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  AI_TIMEOUT,
  APP_URL,
  app,
  controlAiReplies,
  foreignRequests,
  playKeyboardGame,
  recordRequests,
  setPlayerType,
  tabToBoard,
  waitForHumanTurnOrEnd,
} from './helpers.ts';

test.describe('keyboard play', () => {
  test('a whole game against the AI with the keyboard only', async ({ page }) => {
    await page.goto(APP_URL);
    const { board, announcer, p1, p2 } = app(page);
    await tabToBoard(page, board);
    await expect(board).toBeFocused();

    const result = await playKeyboardGame(page, page);
    expect(await p1.count()).toBeGreaterThan(3);
    expect(await p2.count()).toBeGreaterThan(2);
    // The result is announced too.
    await expect(announcer).toContainText(result);
    // And the board ignores keys once the game is over.
    const pieces = (await p1.count()) + (await p2.count());
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    expect((await p1.count()) + (await p2.count())).toBe(pieces);
    await expect(board).toHaveAttribute('aria-disabled', 'true');
  });

  test('keys are ignored while the AI is thinking', async ({ page }) => {
    // The AI's reply is held, so the keys are sure to arrive during its turn.
    const ai = await controlAiReplies(page);
    await page.goto(APP_URL);
    const { board, p1, p2 } = app(page);
    await tabToBoard(page, board);
    await ai.hold();
    await page.keyboard.press('Enter');
    await expect(board).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await expect(p2).toHaveCount(0);
    await ai.release();
    await waitForHumanTurnOrEnd(page);
    await expect(p1).toHaveCount(1);
    await expect(p2).toHaveCount(1);
    // ArrowLeft was ignored too: the selection is still the middle column.
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-3');
  });

  test('arrows, Home and End move the selection and skip full columns', async ({ page }) => {
    await page.goto(APP_URL);
    const { board, p1, p2 } = app(page);
    // Human against human, chosen with the keyboard: Player Two's Human/AI switch.
    const p2Type = page.getByRole('radiogroup', { name: 'Player Two', exact: true });
    await p2Type.getByRole('radio', { name: 'AI' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(p2Type.getByRole('radio', { name: 'Human' })).toBeChecked();

    await board.focus();
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-3');
    await page.keyboard.press('ArrowRight');
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-4');
    await page.keyboard.press('End');
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-6');
    await page.keyboard.press('Home');
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-0');
    // Fill column 1 (Enter and Space both drop).
    for (let i = 0; i < 6; i++) await page.keyboard.press(i % 2 ? ' ' : 'Enter');
    await expect(p1).toHaveCount(3);
    await expect(p2).toHaveCount(3);
    // The full column is skipped.
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-1');
    await page.keyboard.press('Home');
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-1');
    await page.keyboard.press('ArrowLeft');
    await expect(board).toHaveAttribute('aria-activedescendant', 'board-col-1');
    await expect(page.locator('#board-col-0')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#board-col-0')).toHaveAttribute(
      'aria-label',
      'Column 1, Player One, Player Two, Player One, Player Two, Player One, Player Two, full, last move',
    );
  });

  test('the selected column is shown while the board has focus', async ({ page }) => {
    await page.goto(APP_URL);
    const { board } = app(page);
    await expect(page.locator('.column.selected')).toHaveCount(0);
    await board.focus();
    await expect(page.locator('.column.selected')).toHaveCount(1);
    await expect(page.locator('.selected-marker')).toHaveCount(1);
    await page.keyboard.press('End');
    await expect(page.locator('#board-col-6')).toHaveClass(/selected/);
  });

  test('the tab order is logical', async ({ page }) => {
    await page.goto(APP_URL);
    const order: string[] = [];
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press('Tab');
      order.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLInputElement;
          const label = el.labels?.[0]?.textContent?.trim();
          // A radio button: its group's name and its own, e.g. "Player One: Human".
          if (el.type === 'radio') return `${el.closest('[role=radiogroup]')?.getAttribute('aria-label')}: ${label}`;
          return el.getAttribute('aria-label') || label || el.textContent?.trim() || el.tagName;
        }),
      );
    }
    expect(order).toEqual([
      'Theme: Classic',
      "Change Player One's colour",
      'Player One: Human',
      "Change Player Two's colour",
      'Player Two: AI',
      'Player Two Difficulty',
      'Board',
      // Start/Restart is disabled until there is a game to restart.
      'Hint',
      'Source code on GitHub (opens in a new tab)',
    ]);
  });
});

test.describe('announcements', () => {
  test('moves, the AI thinking and the hint are announced once each', async ({ page }) => {
    await page.goto(APP_URL);
    const { board, announcer, hint } = app(page);
    // Exactly one live region on the page.
    await expect(page.locator('[aria-live], [role="status"], [role="alert"]')).toHaveCount(1);
    await expect(announcer).toHaveAttribute('aria-live', 'polite');
    await expect(announcer).toHaveText('');

    const changes: string[] = [];
    await page.exposeFunction('recordAnnouncement', (text: string) => changes.push(text));
    await announcer.evaluate((el) => {
      new MutationObserver(() => (window as unknown as { recordAnnouncement: (t: string) => void })
        .recordAnnouncement(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
    });

    await board.focus();
    await page.keyboard.press('Enter');
    await expect(announcer).toHaveText(/^Player Two, column [1-7]$/, { timeout: AI_TIMEOUT });

    await expect(hint).toBeEnabled();
    await hint.click();
    await expect(hint).toBeDisabled();
    await expect(announcer).toHaveText(/^Hint: column [1-7]$/, { timeout: AI_TIMEOUT });
    const hinted = Number((await announcer.textContent())!.match(/\d/)![0]) - 1;
    await expect(page.locator(`#board-col-${hinted}`)).toHaveClass(/hint/);
    await expect(page.locator('.hint-marker')).toHaveCount(1);
    await expect(page.locator(`#board-col-${hinted}`)).toHaveAttribute('aria-label', /, hint$/);

    // Each event changed the region once, with no repeats.
    expect(changes).toEqual([
      'Player One, column 4. Player Two is thinking…',
      expect.stringMatching(/^Player Two, column [1-7]$/),
      expect.stringMatching(/^Hint: column [1-7]$/),
    ]);
  });

  test('the result is announced at the end', async ({ page }) => {
    await page.goto(APP_URL);
    const { board, announcer } = app(page);
    await board.focus();
    const result = await playKeyboardGame(page, page);
    await expect(announcer).toHaveText(new RegExp(`^Player (One|Two), column [1-7]\\. ${result.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });
});

test.describe('controls', () => {
  test('labels, ids and value text', async ({ page }) => {
    await page.goto(APP_URL);
    await setPlayerType(page, 'Player One', 'AI');
    const ids = await page.locator('[id]').evaluateAll((els) => els.map((el) => el.id));
    expect(new Set(ids).size).toBe(ids.length);
    const p1Slider = page.getByRole('slider', { name: 'Player One Difficulty' });
    const p2Slider = page.getByRole('slider', { name: 'Player Two Difficulty' });
    await expect(p1Slider).toHaveAttribute('aria-valuetext', 'Level 1 of 5');
    await p2Slider.focus();
    await page.keyboard.press('End');
    await expect(p2Slider).toHaveAttribute('aria-valuetext', 'Level 5 of 5 (hardest)');
    for (const player of ['Player One', 'Player Two']) {
      const group = page.getByRole('radiogroup', { name: player, exact: true });
      await expect(group.getByRole('radio', { name: 'AI' })).toBeChecked();
      await expect(group.getByRole('radio', { name: 'Human' })).not.toBeChecked();
    }
  });

  test('the colour picker opens from the tile, works by keyboard and returns focus', async ({ page }) => {
    await page.goto(APP_URL);
    const tile = page.getByRole('button', { name: "Change Player Two's colour" });
    await expect(tile).toHaveClass(/p2-circle/);
    await tile.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: "Player Two's colour" });
    await expect(dialog).toBeVisible();
    // Player One's colour (red) isn't offered; the current one is pressed and focused.
    await expect(dialog.getByRole('button', { name: 'Red' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Yellow' })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: 'Yellow' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Lavender' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('button', { name: 'Lavender' })).toHaveAttribute('aria-pressed', 'true');
    // A mouse click reaches the swatches too (nothing on the page covers the dialog).
    await dialog.getByRole('button', { name: 'Seafoam' }).click();
    await expect(dialog.getByRole('button', { name: 'Seafoam' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(tile).toBeFocused();
    await expect(tile).toHaveCSS('background-color', 'rgb(159, 226, 191)');
  });
});

test.describe('axe', () => {
  for (const theme of ['classic', 'minimal', 'arcade'] as const)
  for (const scheme of ['light', 'dark'] as const) {
    test(`no serious or critical violations (${theme}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`${APP_URL}?theme=${theme}`);
      const scan = async (state: string) => {
        const results = await new AxeBuilder({ page }).analyze();
        const bad = results.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${state}: ${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
        expect(bad).toEqual([]);
      };
      await scan('start');

      const { board, hint } = app(page);
      await board.focus();
      await page.keyboard.press('Enter');
      await waitForHumanTurnOrEnd(page);
      await hint.click();
      await expect(page.locator('.hint-marker')).toHaveCount(1, { timeout: AI_TIMEOUT });
      await scan('mid-game with a hint');

      await page.getByRole('button', { name: "Change Player One's colour" }).click();
      await scan('colour picker open');
      await page.keyboard.press('Escape');

      await app(page).restart.click();
      await setPlayerType(page, 'Player One', 'AI');
      await scan('both players AI');
    });
  }
});

test('no requests to other hosts', async ({ page }) => {
  const urls = recordRequests(page);
  await page.goto(APP_URL);
  const { board, hint } = app(page);
  await board.focus();
  await page.keyboard.press('Enter');
  await waitForHumanTurnOrEnd(page);
  await hint.click();
  await expect(page.locator('.hint-marker')).toHaveCount(1, { timeout: AI_TIMEOUT });
  await board.focus();
  await playKeyboardGame(page, page);
  expect(urls.length).toBeGreaterThan(0);
  expect(foreignRequests(urls)).toEqual([]);
});
