# Connect 4 (Vue 3 + TypeScript + Vite)

Connect Four against a friend or an AI (six difficulty levels, a perfect solver at the top) that runs in a Web Worker. Deployed to GitHub Pages under `/connect-4-vue/`.

## Verify every change

Node 22 (`.nvmrc`). Run all of these and report each exit code:

```
npm ci
npm run lint
npm run typecheck
npm test          # unit + characterization tests (Node's test runner, about a minute)
npm run build
npm run e2e       # builds, then Playwright in Chromium, Firefox and WebKit
```

`npm run e2e` needs browsers once: `npx playwright install chromium firefox webkit`. If they can't be installed (e.g. no network), say so and rely on the `e2e` job in CI (`.github/workflows/ci.yml`), which runs on every pull request. Don't claim e2e passed without seeing it pass.

## Where things are

- `src/game/`: board helpers and win/draw detection (`board.ts`, `status.ts`).
- `src/ai/`: `levels.ts` (the difficulty levels: novice play at 0-1, search at 2-4 with occasional hasty turns at 2, solver plus search at 5), `search.ts` (alpha-beta search and heuristic evaluation), `solver.ts` (perfect solver), `review.ts` (post-game review: per-move verdicts, the pivot, the forced line) and `review.worker.ts` (runs it after a game, imported with `?worker&inline` like the AI's worker), `bitboard.ts` (the fast position all three use), `chooseMove.ts` (handles a worker request: injectable `random`, the ~500 ms minimum reply time), `agent.worker.ts` (worker entry, imported with `?worker&inline`).
- `src/components/ConnectFour.vue`: the game UI, keyboard, mouse and touch play, the compact (phone) layout, screen-reader announcements and the review mode (offered after a game, never forced). `PlayerPanel.vue`, `DifficultySlider.vue`, `ThemeSwitcher.vue`, `ColorPicker.vue`, `ColorSwatches.vue` and `SettingsSheet.vue` are its parts.
- `src/theme.ts`: the three themes (Classic, Minimalist, Arcade), their piece palettes and how the starting theme is chosen. `src/assets/css/styles.scss` holds each theme's custom properties, layout (grid areas) and piece markings.
- `tests/characterization/`: tests that pin game and AI behaviour. Read its README before touching `src/game/` or `src/ai/`.
- `tests/unit/`: AI tactics (takes wins, blocks losses at levels 3-5, at level 2 on careful turns, and at 0-1 without deliberate mistakes), the levels (level 5 keeps the best result, forced wins, novice vision), how often the centre-and-bottom-row plan beats each level (`novice-plan.test.mjs`), the worker protocol, the bitboard and solver (checked against the board helpers and brute force), and the game review (checked against brute force and a fresh solver).
- `tests/e2e/`: Playwright: accessibility (axe-core, keyboard, live regions), embedding (sandboxed iframes, no requests to other hosts, 390 px layout), and the game review (`review.spec.ts`). `tests/e2e/server.mjs` serves `dist/` like GitHub Pages.
- `scripts/review-game.mjs`: prints the review of a game from the command line.
- `scripts/skill-ladder.mjs`: measures the difficulty curve (every level against every other and three reference bots, with ratings and solver-graded mistake rates), and plays two versions of the AI against each other (`--baseline`). Results in `docs/skill-ladder.md`.

## Rules

- **Pinned behaviour.** Refactors must not change any expected value in `tests/characterization/` (including `golden-positions.mjs`). If a pin fails, fix the code. If the old behaviour really is wrong, stop and ask before changing it. An intentional change re-records only the affected pins, says which ones changed in the commit message, and is noted in `tests/characterization/README.md`.
- **AI changes** (evaluation, search, difficulty) need evidence: run `scripts/skill-ladder.mjs`, and with `--baseline <previous version> --vs-baseline` against the previous version (check it out with `git worktree`), and put the results in the pull request and `docs/skill-ladder.md`. Every level must open in the centre column with randomness disabled, and levels 3-5 always (pinned). Levels 3-5 must never miss a win in one or a needed block, and level 2 only on its hasty turns (a quarter of them, played as level 1 plays; pinned).
- **Randomness:** the AI takes a `random` function; every random choice takes its best branch at 0. Tests pass constants (`0` = no deliberate mistakes; `0.99` = every mistake the level allows). Keep that meaning. Level 5's solver and search are limited by node counts, not time, so a move depends only on the board, the level and `random`.
- **Embedding:** no network requests except the app's own files. The worker is bundled inline and started from a `blob:` URL as a classic worker so it runs in an iframe sandboxed with `allow-scripts` alone. Don't switch it back to `new Worker(new URL(...))` or a module worker. Lint rejects both, and a plain `?worker` import (`eslint.config.js`); the e2e tests check it in the browsers.
- **Accessibility:** keep keyboard play (arrows, Home/End, Enter/Space), the live-region announcements and the non-colour piece markings working in every theme. The e2e tests and the axe scan (each theme, light and dark) cover these.
- **Themes and layouts:** a UI change must work in all three themes, at the widths the e2e tests check (390, 900, 1100 and 1280 px), and in the compact layout (under 760 px wide or 500 px tall), which must fit one screen without scrolling at the phone sizes in `tests/e2e/compact.spec.ts`, portrait and landscape. Its height is `--app-height`, measured in `ConnectFour.vue`, and the page is locked from scrolling when it fits (`html.compact-fits`). Don't size it with `100vh`/`100dvh` or give it a `vh` minimum: on iPhone Safari those don't match the visible screen, and desktop browsers (and so the e2e tests) can't show the difference. `tests/unit/compact-sizing.test.mjs` reads the stylesheet and fails on viewport-height units in compact rules, other than the `var(--app-height, 100dvh)` fallback.
- **Aiming:** the preview (ring and disc) shows for mouse hover, a touch being held, or keyboard use, never just because the board has focus. Board measurements are ratios of the cell size (`--gap-ratio` etc. in `styles.scss`), so the board can fit the height as well as the width. Fonts are bundled from `@fontsource/*`; don't add fonts or assets from other hosts.
- **Game review is optional:** it's offered after a game (a Review button in the hint's place), never forced; Restart works as before and nothing waits for the review worker.
- **Screenshots** in `docs/screenshots/` change only through `npm run e2e:screenshots`, and only when the UI changes.
- Work on a branch and open a pull request; `master` deploys automatically on merge (`.github/workflows/deploy.yml`).
