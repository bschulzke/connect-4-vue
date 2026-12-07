// The solver (src/ai/solver.ts) must give the exact game-theoretic score.
// Checked against a plain brute-force negamax over the app's own board
// helpers (src/game/board.ts), on late positions from seeded random games
// where brute force is affordable.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Position, WIDTH } from '../../src/ai/bitboard.ts';
import { SearchLimitReached, Solver } from '../../src/ai/solver.ts';
import { emptyBoard, isValidMove, isWinningState, makeMove } from '../../src/game/board.ts';

const CELLS = 42;
const div2 = (x) => Math.trunc(x / 2);
const other = (player) => (player === 1 ? 2 : 1);

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 2 ** 32;
  };
}

function undoMove(board, col) {
  const row = board[col].findIndex((cell) => cell !== 0);
  board[col][row] = 0;
}

/**
 * The score by definition: a win for the player to move scores
 * (43 - stones on the board before the winning move) / 2, a draw 0.
 */
function bruteForce(board, toMove, stones) {
  const legal = [...Array(WIDTH).keys()].filter((c) => isValidMove(board, c));
  if (legal.length === 0) return 0;
  let best = -Infinity;
  for (const col of legal) {
    makeMove(board, col, toMove);
    const score = isWinningState(board, toMove)
      ? div2(CELLS + 1 - stones)
      : 0 - bruteForce(board, other(toMove), stones + 1);
    undoMove(board, col);
    if (score > best) best = score;
  }
  return best;
}

/** Random positions with `stones` stones, no four and no immediate win for the mover. */
function latePositions(count, stones, seed) {
  const random = seededRandom(seed);
  const found = [];
  while (found.length < count) {
    const board = emptyBoard();
    let toMove = 1;
    let ok = true;
    for (let i = 0; i < stones && ok; i++) {
      const legal = [...Array(WIDTH).keys()].filter((c) => isValidMove(board, c));
      const col = legal[Math.floor(random() * legal.length)];
      makeMove(board, col, toMove);
      if (isWinningState(board, toMove)) ok = false;
      toMove = other(toMove);
    }
    if (ok) found.push({ board, toMove });
  }
  return found;
}

describe('solver', () => {
  const solver = new Solver({ tableEntries: 1 << 18 });

  it('gives the exact score, its sign, and every move’s score, as brute force does (60 positions)', () => {
    let wins = 0;
    let losses = 0;
    let draws = 0;
    for (const [stones, seed] of [
      [34, 1],
      [32, 2],
      [31, 3],
    ]) {
      for (const { board, toMove } of latePositions(20, stones, seed)) {
        const position = Position.fromBoard(board, toMove);
        const expected = bruteForce(board, toMove, stones);
        solver.reset();
        assert.equal(solver.solve(position), expected);
        solver.reset();
        assert.equal(solver.solve(position, true), Math.sign(expected));

        solver.reset();
        const scores = solver.analyze(position);
        for (let col = 0; col < WIDTH; col++) {
          if (!isValidMove(board, col)) {
            assert.equal(scores[col], null);
            continue;
          }
          makeMove(board, col, toMove);
          const score = isWinningState(board, toMove)
            ? div2(CELLS + 1 - stones)
            : 0 - bruteForce(board, other(toMove), stones + 1);
          undoMove(board, col);
          assert.equal(scores[col], score, `column ${col}`);
        }
        if (expected > 0) wins++;
        else if (expected < 0) losses++;
        else draws++;
      }
    }
    // The sample covers all three outcomes.
    assert.ok(wins > 0 && losses > 0 && draws > 0, `wins ${wins}, losses ${losses}, draws ${draws}`);
  });

  it('scores an immediate win without searching', () => {
    // Player one has three in column 0 and moves: wins with the 7th stone.
    const position = Position.fromMoves('121212');
    solver.reset();
    assert.equal(solver.solve(position), div2(CELLS + 1 - 6));
    assert.equal(solver.nodes, 0);
  });

  it('throws SearchLimitReached past its node limit', () => {
    const limited = new Solver({ tableEntries: 1 << 18 });
    limited.nodeLimit = 1000;
    assert.throws(() => limited.solve(Position.fromMoves('44')), SearchLimitReached);
  });
});
