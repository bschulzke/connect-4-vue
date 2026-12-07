# Characterization tests

These tests were first written to pin how the 2023 app behaves, so the migration to Vite, TypeScript and the Composition API could be checked against it. They describe what the code **does**, not what it should do: several tests pin quirks on purpose (listed below), and any intentional change to the pinned behaviour is recorded in this file. The game logic is still pinned as recorded in 2023; the AI was rebuilt in December 2026 and its pins re-recorded (see "Intentional changes" below).

```
npm run test:characterization
```

They use Node's built-in test runner and need no `npm install`: the modules they load (`src/game/`, `src/ai/`) are TypeScript with no dependencies, which Node runs by stripping the types. They need Node 22.6 or later (the script passes `--experimental-strip-types`, which is the default from Node 22.18); they were recorded on Node 22. `npm test` runs these together with the unit tests in `tests/unit/`.

## What is pinned

- **Win and draw detection** (`win-detection.test.mjs`): named positions for horizontal, vertical and both diagonal directions, including corners and edges; three-in-a-row and broken lines that are not wins; a full-board draw and a full board where the last piece wins; all 69 possible lines for both players, in both the component and the worker; agreement with a plain reference checker on 2,000 seeded random games; where a dropped piece lands and when a column is full.
- **AI choice** (`ai-choice.test.mjs`), always with `Math.random` stubbed:
  - Hand-built positions at difficulty `"3"`: opening, block, immediate win, win over block.
  - The opening move: the centre column at every level with randomness disabled, and at levels 3-5 whatever the randomness.
  - 24 recorded positions (`golden-positions.mjs`): the move at each level 0-5.
  - The move each level picks in one middle-game position.
  - Deliberate mistakes: levels 0 and 1 find wins and blocks with randomness disabled and miss them when making every mistake; levels 2-5 never miss them.
  - Hints (level 5).
  - The worker's message format, its reply, and its minimum ~500 ms reply time.

## How randomness is controlled

The AI calls `Math.random` (or the `random` function passed to it) for every random choice it makes: whether a novice level notices a win, a threat or a trap, and which move to pick among its preferences (a softmax over scores). Each choice takes its "best" branch when the value is 0. Tests pass a constant instead: `0` means "no deliberate mistakes"; `0.99` means "every mistake the level allows" (the novice levels miss whatever they can miss and choose from the far end of their preferences). If the code ever consumes randomness differently, the adapter must translate so these two constants keep the same meaning.

Before December 2026 the constants meant "base search depth, never skip a move" (`0`) and "last depth option, skip every move at level 0" (`0.99`). The new meanings play the same roles: `0` is the level at its most careful, `0.99` at its most careless.

## The adapter

The tests import only from `adapter.mjs`, which exports `gameStatus`, `landingRow`, `isValidMove`, `workerIsWinningState`, `aiMove` and `workerRequest` on top of the app's modules:

- `src/game/board.ts` and `src/game/status.ts`: the board, win check and status text the component uses. Since the migration the component and the AI share one win check, so `workerIsWinningState` and `gameStatus` test the same function.
- `src/ai/levels.ts`: the difficulty levels (`pickMove`). Randomness is passed in, so tests pass their stub instead of replacing `Math.random`.
- `src/ai/chooseMove.ts`: what the worker does with a message, including the delay. `src/ai/agent.worker.ts` only connects it to the worker's `onmessage`, so the real `Worker` is not covered here.

The 2023 recording used `legacy-adapter.mjs` (in git history), which loaded `public/agent.js` in a `vm` context and evaluated the `<script>` block of the old `ConnectFour.vue`. Moving to the new adapter changed only the import line of each test file. Expected values in the test files and in `golden-positions.mjs` should not change; any that do are behaviour changes and need calling out. (The AI overhaul removed the adapter's `aiEvaluation` and `aiSearchDepth`, which exposed internals of the old search.)

## Intentional changes since the first recording

The scoring fix (branch `fix-evaluation-heuristic`) changed the AI on purpose. Its pins were re-recorded once, and the old values are in git history:

1. `countThreats` and `isWinningState` reversed the board's columns in place, so every other threat pattern was matched against an upside-down board. The mover's own column threats were never counted and the opponent's were counted twice. They now reverse a copy.
2. Threats along rows counted 0.2x and threats in a column 1x, because the code read the column-major board as if it were row-major. Rows now count 1x and columns 0.2x.
3. The opponent's `0.0.0` pattern had a typo (`$}`) and could never match, and its weight was 0.1 where the mover's is 0.5. It now matches with weight 0.5, so the evaluation is symmetric between players (pinned by a test).

The AI overhaul (December 2026, branch `feat/ai-levels`) replaced the AI on purpose: `src/ai/alphaBeta.ts` was removed and the levels rebuilt in `src/ai/levels.ts` on the bitboard search and solver (the reasons and the evidence are in `docs/skill-ladder.md`). Its pins were re-recorded once, and the old values are in git history:

1. **Difficulty 3:** `afterCentreOpening` 1 -> 2 and `midgame` 1 -> 4.
2. **Recorded positions:** the move is now recorded at every level, not only at difficulty 3. At difficulty 3, 4 of the 24 moves changed (#4 1->2, #11 5->2, #12 1->4, #15 2->3). The evaluation scores were removed with the old evaluation.
3. **Midgame position, each level:** `{0: 4, 1: 1, 2: 4, 3: 1, 4: 2, 5: 2}` -> `{0: 2, 1: 2, 2: 1, 3: 4, 4: 4, 5: 2}`.
4. **Removed:** the old evaluation's scores and symmetry, the search depth each level could use, and level 0's skip rule (probability 0.4, leftmost column when every move is skipped). Replaced by the "deliberate mistakes" tests and by unit tests of the new parts (`tests/unit/levels.test.mjs`, `bitboard.test.mjs`, `solver.test.mjs`).
5. **Unchanged:** the hints (level 5 suggests 3, 2 and 2), the opening in the centre with randomness disabled, the block and win positions, and the worker protocol. The worker now counts search time towards its ~500 ms minimum instead of waiting 500 ms and then searching; the reply-time test passes as before.

The novice fix (December 2026, branch `fix/novice-open-three`) made levels 0 and 1 notice a move that would give the opponent two threats at once (centre, then along the bottom row, had beaten them in four moves 69% and 88% of the time), and made the search see a double threat a move earlier. Pins re-recorded:

1. **Recorded positions, level 5:** #12 3 -> 4, #18 4 -> 3.
2. **Deliberate mistakes:** making every mistake, level 0 now answers the column threat in column 6 instead of 1 (still missing the block). Level 1 now blocks that threat even then, so its "misses a block" pin moved to the bottom-row threat (it plays 1 instead of 3).
3. `tests/unit/novice-plan.test.mjs` pins how often the plan still works: 20-50% against level 0, at most 15% against level 1, never from level 2 up.

The level 2 bridge (December 2026, branch `feat/level-2-bridge`) made a quarter of level 2's turns hasty, played as level 1 plays, because the step from level 1 (which hands over wins now and then) to level 2 (which never did) felt too large. It also raised level 3's softmax temperature from 6 to 10. Pins changed:

1. **"Levels 2-5 never miss a win or a block"** is now "levels 3-5"; level 2 is pinned to never miss on a careful turn (`Math.random` below 0.75) and, making every mistake, to play as level 1 does (it misses the bottom-row block).
2. **Unit tests:** level 2's tactics are checked on careful turns only, and the bottom-row plan may beat level 2 at most 5% of the time (it never did before). Recorded moves (randomness disabled) are unchanged: a careful turn picks the same move, and level 3's best move doesn't depend on its temperature.

To measure the AI, or to play two versions against each other, use `scripts/skill-ladder.mjs` (usage in its header).

## Known quirks (pinned as-is)

1. **The worker ignores `validMoves`** (the first element of the message) and works out legal moves itself. In 2023 the component filled it from a buggy `getValidMoves()` (it indexed the column-major board as if it were row-major); since the migration it sends the correct legal moves, and the worker still ignores them.
2. **Full board:** the worker replies `undefined`.
3. **Level values are strings** from the slider (`"0"`–`"5"`), the number `1` initially, and the number `5` for hints. All are handled the same way.

Not covered here: anything that needs a browser (rendering, clicks, the real `Worker`, Vue's reactivity and computed caching, colour pickers). (In 2023 a hint could also be requested after the game was over, sending `player` 0; since the migration the component ignores hint requests then.)
