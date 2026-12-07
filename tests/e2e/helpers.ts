import { expect, type Frame, type Locator, type Page } from '@playwright/test';

// Ports match tests/e2e/server.mjs.
export const APP_URL = 'http://localhost:4310/connect-4-vue/';
export const APP_ORIGINS = ['http://localhost:4310', 'http://localhost:4312'];
export const HARNESS_ORIGIN = 'http://localhost:4311';

/**
 * How long to wait for the AI. A level-5 hint takes about 2.5 s in Chromium
 * and 8-10 s in Firefox on a laptop, more with tests running in parallel.
 */
export const AI_TIMEOUT = 30_000;

export function harnessUrl({ sandbox = 'none', cors = false, width = 390, height = 600 } = {}): string {
  const query = new URLSearchParams({ sandbox, cors: cors ? '1' : '0', width: String(width), height: String(height) });
  return `${HARNESS_ORIGIN}/harness.html?${query}`;
}

/** The app's frame on a harness page, once it has loaded. */
export async function appFrame(page: Page): Promise<Frame> {
  await expect.poll(() => page.frames().length).toBeGreaterThan(1);
  const frame = page.frames().find((f) => f !== page.mainFrame());
  if (!frame) throw new Error('no app frame');
  await frame.waitForLoadState();
  return frame;
}

/** Locators for the app, on its own page or inside the harness frame. */
export function app(scope: Page | Frame) {
  return {
    board: scope.getByRole('listbox', { name: 'Board' }),
    columns: scope.locator('.column'),
    p1: scope.locator('.circle.p1'),
    p2: scope.locator('.circle.p2'),
    announcer: scope.getByTestId('announcer'),
    victory: scope.locator('.victory-text'),
    hint: scope.getByRole('button', { name: 'Hint' }),
    restart: scope.getByRole('button', { name: /^(Start|Restart)$/ }),
    github: scope.getByRole('link', { name: /GitHub/ }),
  };
}

/**
 * In the compact layout (phones, short screens) the theme, players and colours
 * are in the settings sheet: opens it if it is there and not open yet.
 */
export async function openSettingsIfCompact(scope: Page | Frame) {
  const button = scope.getByRole('button', { name: 'Settings', exact: true });
  if ((await button.count()) === 0) return;
  if (await scope.getByRole('dialog', { name: 'Settings' }).isVisible()) return;
  await button.click();
  await expect(scope.getByRole('dialog', { name: 'Settings' })).toBeVisible();
}

/** Sets a player to Human or AI with their two-way switch (radio buttons). */
export async function setPlayerType(scope: Page | Frame, player: 'Player One' | 'Player Two', type: 'Human' | 'AI') {
  await openSettingsIfCompact(scope);
  await scope.getByRole('radiogroup', { name: player, exact: true }).getByRole('radio', { name: type, exact: true }).check();
}

/** Chooses a theme with the Theme switcher. */
export async function setTheme(scope: Page | Frame, label: 'Classic' | 'Minimalist' | 'Arcade') {
  await openSettingsIfCompact(scope);
  await scope.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: label, exact: true }).check();
}

/** Presses Tab until the board has focus, so the test only uses the keyboard. */
export async function tabToBoard(page: Page, board: Locator): Promise<number> {
  for (let presses = 1; presses <= 25; presses++) {
    await page.keyboard.press('Tab');
    if (await board.evaluate((el) => el === document.activeElement)) {
      return presses;
    }
  }
  throw new Error('the board never got focus from Tab');
}

/** Waits until the board takes input again (AI done) or the game is over. Returns true if over. */
export async function waitForHumanTurnOrEnd(scope: Page | Frame): Promise<boolean> {
  const { board, victory } = app(scope);
  await expect
    .poll(async () => (await victory.textContent())?.trim() || (await board.getAttribute('aria-disabled')), {
      timeout: AI_TIMEOUT,
    })
    .not.toBe('true');
  return ((await victory.textContent()) ?? '').trim() !== '';
}

/**
 * Plays a whole game against the AI with the keyboard only: Enter in the
 * selected column, moving right now and then so the game varies.
 * Returns the result text.
 */
export async function playKeyboardGame(page: Page, scope: Page | Frame): Promise<string> {
  const { victory } = app(scope);
  for (let turn = 0; turn < 22; turn++) {
    if (await waitForHumanTurnOrEnd(scope)) break;
    if (turn % 3 === 2) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
  }
  await expect(victory).toHaveText(/wins!|Cat's game!/, { timeout: AI_TIMEOUT });
  return ((await victory.textContent()) ?? '').trim();
}

/** Records every request the page (and its frames and workers) makes. */
export function recordRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  return urls;
}

/** Requests that went anywhere but the app's and the harness's own origins (data: and blob: are local). */
export function foreignRequests(urls: string[]): string[] {
  const allowed = new Set([...APP_ORIGINS, HARNESS_ORIGIN]);
  return urls.filter((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) return false;
    return !allowed.has(new URL(url).origin);
  });
}

/**
 * Lets a test hold the AI's replies, so it can look at the page during the
 * AI's turn without racing the reply. Call before page.goto. The worker
 * itself is untouched (still the app's own classic worker from a blob: URL);
 * only delivery of its messages to the page is paused, then replayed in order
 * by release().
 */
export async function controlAiReplies(page: Page) {
  await page.addInitScript(() => {
    const RealWorker = window.Worker;
    const held: (() => void)[] = [];
    const w = window as unknown as { __aiHold: boolean; __aiRelease: () => void };
    w.__aiHold = false;
    w.__aiRelease = () => {
      w.__aiHold = false;
      held.splice(0).forEach((deliver) => deliver());
    };
    class HoldableWorker extends RealWorker {
      set onmessage(handler: ((e: MessageEvent) => void) | null) {
        super.onmessage = handler
          ? (e: MessageEvent) => {
              if (w.__aiHold) held.push(() => handler.call(this, e));
              else handler.call(this, e);
            }
          : null;
      }
      get onmessage() {
        return super.onmessage;
      }
    }
    window.Worker = HoldableWorker;
  });
  return {
    hold: () => page.evaluate(() => ((window as unknown as { __aiHold: boolean }).__aiHold = true)),
    release: () => page.evaluate(() => (window as unknown as { __aiRelease: () => void }).__aiRelease()),
  };
}
