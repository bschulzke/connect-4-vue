// Adapter between the characterization tests and the app's modules.
//
// The game-logic exports are the same as the adapter used for the 2023
// recording (see git history for legacy-adapter.mjs). The AI exports changed
// with the AI overhaul (December 2026): see README.md in this folder. The
// modules are TypeScript; Node runs them directly by stripping the types (the
// test scripts pass --experimental-strip-types for Node versions where that is
// not yet the default).

import { getRowForMove, isValidMove as boardIsValidMove, isWinningState } from '../../src/game/board.ts';
import { gameStatus as boardStatus } from '../../src/game/status.ts';
import { pickMove } from '../../src/ai/levels.ts';
import { chooseMove } from '../../src/ai/chooseMove.ts';

/** Used when a test does not stub randomness, so an unexpected call fails loudly. */
function noRandomness() {
  throw new Error('the AI called Math.random but the test did not provide a stub');
}

/** What the UI derives from a board: who has won, whether it is a draw, and the status text. */
export function gameStatus(game) {
  return boardStatus(clone(game));
}

/** Row index (0 = top) that a piece dropped in this column lands in, or undefined if the column is full. */
export function landingRow(game, col) {
  return getRowForMove(clone(game), col);
}

/** Whether the UI accepts a drop in this column. */
export function isValidMove(game, col) {
  return boardIsValidMove(clone(game), col);
}

/** The win check the AI uses (since the migration, the same function the UI uses). */
export function workerIsWinningState(game, playerNum) {
  return isWinningState(clone(game), playerNum);
}

/**
 * The column the AI picks, calling it directly (no message, no delay).
 * `level` is passed exactly as the app passes it: the difficulty slider sends
 * strings "0".."5", the initial value is the number 1, and hints send the number 5.
 * `random` replaces Math.random for the AI. `other` is accepted for the old
 * call shape and ignored: the AI works out the opponent itself.
 */
export function aiMove(game, { player, level, random }) {
  return pickMove(clone(game), player, level, random ?? noRandomness);
}

/**
 * Sends the exact message the component sends to the worker and resolves with
 * the posted reply and how long it took. Message shape:
 *   [validMoves, board, playerNumber, otherPlayerNumber, level]
 * Runs the worker's handler (src/ai/chooseMove.ts) directly; with
 * realTimers false the ~500 ms delay resolves immediately.
 */
export async function workerRequest(message, { random, realTimers = false } = {}) {
  const replies = [];
  const started = performance.now();
  await chooseMove(clone(message), {
    post: (move) => replies.push(move),
    delay: realTimers ? undefined : () => Promise.resolve(),
    random: random ?? noRandomness,
  });
  return { replies, elapsedMs: performance.now() - started };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
