# Connect-4 in Vue

[![CI](https://github.com/bschulzke/connect-4-vue/actions/workflows/ci.yml/badge.svg)](https://github.com/bschulzke/connect-4-vue/actions/workflows/ci.yml)

Play Connect Four against a friend or an alpha-beta search AI. Built with Vue 3, TypeScript and Vite; the AI runs in a Web Worker.

## Themes

Three looks, switched with the Theme control at the top of the page: **Classic** (the physical game, the default), **Minimalist** (ink and paper) and **Arcade** (dark and glowing). Classic and Minimalist follow the system's light or dark setting; Arcade is always dark. In every theme the two players' pieces differ by a marking (ring and stripes, solid and hollow, ring and diamond) as well as by colour, and each theme has its own six piece colours.

The choice is saved in the browser (`localStorage`) where that's allowed. A page can also pick one with `?theme=classic`, `?theme=minimal` or `?theme=arcade`, which wins over the saved choice, for example in an embed's `src`.

Screenshots of each theme are in [`docs/screenshots/`](docs/screenshots/).

## Playing

- **Mouse:** hovering a column shows where your piece would land; click to drop it.
- **Touch:** press a column to aim, slide left or right to move the aim, and let go to drop. Drag well above or below the board to cancel. A quick tap drops straight away. Touches that start on the board don't scroll the page.
- **Keyboard:** Tab to the board, Left and Right to choose a column (Home and End jump to the ends), Enter or Space to drop. The cursor only shows when you're using the keyboard.

On phones and other narrow or short screens (under 760 px wide or 500 px tall) the game fits on one screen with no scrolling: the theme, players, difficulty and colours move into a **Settings** sheet, also opened by tapping either player. Turned sideways, the board sits on the left. If a screen is too small even for that (very large text, a tiny embed), the page scrolls instead of cutting anything off.

## Project setup

Needs Node 22 (see `.nvmrc`).

```
npm install
```

### Develop with hot reload
```
npm run dev
```

### Build for production and preview the build
```
npm run build
npm run preview
```

The production build is served from `/connect-4-vue/`, as on GitHub Pages; `npm run preview` uses the same base path.

### Checks
```
npm run lint
npm run typecheck
npm test
```

`npm test` runs the unit tests and the characterization tests (`tests/characterization/`, see the README there). `npm run test:characterization` runs only the latter.

### End-to-end tests
```
npx playwright install chromium firefox   # once
npm run e2e
```

`npm run e2e` builds the app and runs the Playwright tests in `tests/e2e/` in Chromium, Firefox and WebKit (Safari's engine): keyboard play, screen-reader announcements, an axe-core scan of every theme in light and dark, the theme switcher, mouse, touch and keyboard aiming, the one-screen phone layout and its settings sheet, requests to other hosts, layout widths, and the app embedded in sandboxed iframes. `tests/e2e/server.mjs` serves `dist/` and the iframe harness on ports 4310-4312. `npm run e2e:screenshots` rewrites the screenshots in `docs/screenshots/` (it is not part of `npm run e2e`).

### Continuous integration
`.github/workflows/ci.yml` runs on every pull request and on `master` after each merge, in two jobs: `checks` (lint, type-check, unit and characterization tests, build) and `e2e` (the Playwright tests in Chromium, Firefox and WebKit). When an e2e test fails, the Playwright report and traces are attached to the run as the `playwright-report` artifact.

`CLAUDE.md` lists the same commands, and the rules for changing the game logic and the AI.

### Measuring the AI
Two scripts play the AI against itself:

- `scripts/compare-agents.mjs` plays two versions of the AI at the same search depth, with randomness off, from all 49 two-move openings. It answers "is the new evaluation stronger?"
- `scripts/skill-ladder.mjs` plays every difficulty level against every other, plus a random bot and a "greedy" bot (takes wins, blocks immediate losses, otherwise random), with real seeded randomness, as players meet them. It reports each pairing's score, a rating per player, and each player's mistake rate, graded by the perfect solver in `src/ai/solver.ts`. It answers "does the difficulty curve rise evenly?" With the current AI it takes about 45 minutes for 40 games per pairing on two cores; most of that is levels 4 and 5 searching.

```
node scripts/skill-ladder.mjs --games 40 --seed 1
```

`src/ai/bitboard.ts` and `src/ai/solver.ts` are a bitboard position and a perfect solver after [Pascal Pons's](http://blog.gamesolver.org/solving-connect-four/). The app doesn't use them to play yet. The solver settles most positions with 12 or more stones in well under a second; earlier positions can take minutes.

### Embedding
The app can be embedded in an `<iframe>`. It makes no requests except for its own files: the fonts (Fredoka, Nunito, Space Grotesk, Inter and Chakra Petch, all under the SIL Open Font License, from [Fontsource](https://fontsource.org)) are bundled with it. Add `?theme=…` to the `src` to choose a theme.

- `sandbox="allow-scripts allow-same-origin"`: everything works.
- `sandbox="allow-scripts"`: works if the server sends `Access-Control-Allow-Origin` (GitHub Pages sends `*`), because the sandboxed page has an opaque origin and fetches its scripts with CORS. Without that header the page doesn't load.
- Add `allow-popups` for the GitHub link, which opens a new tab. Without it, clicking the link does nothing.

### Deploy to GitHub Pages

Deployment is automatic: every push to `master`, including a merged pull request, runs `.github/workflows/deploy.yml`, which lints, tests and builds the site and publishes `dist/` to GitHub Pages. To redeploy without a new commit, run the workflow from the Actions tab ("Deploy to GitHub Pages" → "Run workflow").

This needs Pages to be set to deploy from GitHub Actions (Settings → Pages → Build and deployment → Source: "GitHub Actions"), which is a one-time change. The old `dist` branch is no longer used.

### GitHub Pages link
https://bschulzke.github.io/connect-4-vue/
