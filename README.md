# Connect-4 in Vue

[![CI](https://github.com/bschulzke/connect-4-vue/actions/workflows/ci.yml/badge.svg)](https://github.com/bschulzke/connect-4-vue/actions/workflows/ci.yml)

Play Connect Four against a friend or an alpha-beta search AI. Built with Vue 3, TypeScript and Vite; the AI runs in a Web Worker.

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

`npm run e2e` builds the app and runs the Playwright tests in `tests/e2e/` in Chromium and Firefox: keyboard play, screen-reader announcements, an axe-core scan, requests to other hosts, and the app embedded in sandboxed iframes. `tests/e2e/server.mjs` serves `dist/` and the iframe harness on ports 4310-4312. `npm run e2e:screenshots` rewrites the screenshots in `docs/screenshots/` (it is not part of `npm run e2e`).

### Continuous integration
`.github/workflows/ci.yml` runs on every pull request and on `master` after each merge, in two jobs: `checks` (lint, type-check, unit and characterization tests, build) and `e2e` (the Playwright tests in Chromium and Firefox). When an e2e test fails, the Playwright report and traces are attached to the run as the `playwright-report` artifact.

`CLAUDE.md` lists the same commands, and the rules for changing the game logic and the AI.

### Embedding
The app can be embedded in an `<iframe>`. It makes no requests except for its own files.

- `sandbox="allow-scripts allow-same-origin"`: everything works.
- `sandbox="allow-scripts"`: works if the server sends `Access-Control-Allow-Origin` (GitHub Pages sends `*`), because the sandboxed page has an opaque origin and fetches its scripts with CORS. Without that header the page doesn't load.
- Add `allow-popups` for the GitHub link, which opens a new tab. Without it, clicking the link does nothing.

### Deploy to GitHub Pages

Deployment is automatic: every push to `master`, including a merged pull request, runs `.github/workflows/deploy.yml`, which lints, tests and builds the site and publishes `dist/` to GitHub Pages. To redeploy without a new commit, run the workflow from the Actions tab ("Deploy to GitHub Pages" → "Run workflow").

This needs Pages to be set to deploy from GitHub Actions (Settings → Pages → Build and deployment → Source: "GitHub Actions"), which is a one-time change. The old `dist` branch is no longer used.

### GitHub Pages link
https://bschulzke.github.io/connect-4-vue/
