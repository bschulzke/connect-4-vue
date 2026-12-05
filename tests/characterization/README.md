# Characterization tests

These tests pin how the 2023 app behaves, so the migration to Vite, TypeScript and the Composition API can be checked against it. They describe what the code **does**, not what it should do: several tests pin quirks on purpose (listed below), and any intentional change to the pinned behaviour is recorded in this file.

```
npm run test:characterization
```

They use Node's built-in test runner and need no `npm install`, so they run even though the old toolchain (`@vue/cli-service`, `node-sass`) may not install on a current Node. They need Node 21 or later (the script passes a glob to `node --test`); they were recorded on Node 22.

## What is pinned

- **Win and draw detection** (`win-detection.test.mjs`): named positions for horizontal, vertical and both diagonal directions, including corners and edges; three-in-a-row and broken lines that are not wins; a full-board draw and a full board where the last piece wins; all 69 possible lines for both players, in both the component and the worker; agreement with a plain reference checker on 2,000 seeded random games; where a dropped piece lands and when a column is full.
- **AI choice** (`ai-choice.test.mjs`), always with `Math.random` stubbed:
  - Hand-built positions at difficulty `"3"`: opening, block, immediate win, win over block.
  - The opening move: the centre column at every search depth.
  - The evaluation function: specific scores, and symmetry between the two players.
  - 24 recorded positions (`golden-positions.mjs`): the move at difficulty `"3"` and the static evaluation score.
  - The search depths each difficulty level can use, and the move each level picks in one middle-game position.
  - Level 0's deliberate bad moves (each move skipped with probability 0.4).
  - Hints (level 5).
  - The worker's message format, its reply, and its ~500 ms delay.

## How randomness is controlled

The AI calls `Math.random` to pick a search depth for the level and, at level 0, to decide whether to skip each move. Tests replace it with a constant: `0` means "base depth, never skip"; `0.99` means "last depth option, always skip". If the new code consumes randomness differently, its adapter must translate so these two constants keep the same meaning.

## Porting the tests after migration

The tests import only from `legacy-adapter.mjs`, which loads `public/agent.js` in a `vm` context and evaluates the `<script>` block of `src/components/ConnectFour.vue` with a stand-in for the component instance. After migration, write a new adapter with the same exports (`gameStatus`, `landingRow`, `isValidMove`, `workerIsWinningState`, `aiMove`, `aiEvaluation`, `aiSearchDepth`, `workerRequest`) on top of the new modules and switch the imports. Expected values in the test files and in `golden-positions.mjs` should not change; any that do are behaviour changes and need calling out.

## Intentional changes since the first recording

The scoring fix (branch `fix-evaluation-heuristic`) changed the AI on purpose. Its pins were re-recorded once, and the old values are in git history:

1. `countThreats` and `isWinningState` reversed the board's columns in place, so every other threat pattern was matched against an upside-down board. The mover's own column threats were never counted and the opponent's were counted twice. They now reverse a copy.
2. Threats along rows counted 0.2x and threats in a column 1x, because the code read the column-major board as if it were row-major. Rows now count 1x and columns 0.2x.
3. The opponent's `0.0.0` pattern had a typo (`$}`) and could never match, and its weight was 0.1 where the mover's is 0.5. It now matches with weight 0.5, so the evaluation is symmetric between players (pinned by a test).

To play two versions of the AI against each other, use `scripts/compare-agents.mjs` (usage in its header).

The opening move is pinned separately: column 3 at every search depth, and at level 0 whenever column 3 is not one of the skipped moves.

## Known quirks (pinned as-is)

1. **Level 0 can skip a winning move.** The skip check runs before the "take an immediate win" check, so when every move is skipped it plays the leftmost legal column, even over a win. Each move is skipped with probability 0.4, so level 0 also opens away from the centre 40% of the time.
2. **The worker ignores `validMoves`** (the first element of the message) and works out legal moves itself. This matters because the component's `getValidMoves()` is wrong (it indexes the column-major board as if it were row-major); its result is never used.
3. **Full board:** the worker replies `undefined`.
4. **Level values are strings** from the slider (`"0"`–`"5"`), the number `1` initially, and the number `5` for hints. All are handled the same way.

Not covered here: anything that needs a browser (rendering, clicks, the real `Worker`, Vue's reactivity and computed caching, colour pickers), and what the component sends when a hint is requested after the game is over (`player` is 0 then).
