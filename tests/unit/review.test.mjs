// Game review (src/ai/review.ts): each move's verdict, the pivot (the last
// move that threw away a result the player had) and the forced line after it.
// Verdicts are checked against brute force on late positions, and against a
// fresh solver with no node limit on recorded games.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { reviewGame } from '../../src/ai/review.ts';
import { pickMove } from '../../src/ai/levels.ts';
import { Position, WIDTH } from '../../src/ai/bitboard.ts';
import { Solver } from '../../src/ai/solver.ts';
import { emptyBoard, getValidMoves, isValidMove, isWinningState, makeMove } from '../../src/game/board.ts';

function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const other = (p) => (p === 1 ? 2 : 1);

/** Win (1), draw (0) or loss (-1) for the player to move, by brute force. */
function bruteValue(board, toMove) {
  let best = -1;
  let any = false;
  for (let col = 0; col < WIDTH; col++) {
    if (!isValidMove(board, col)) continue;
    any = true;
    const next = board.map((c) => c.slice());
    makeMove(next, col, toMove);
    const v = isWinningState(next, toMove) ? 1 : 0 - bruteValue(next, other(toMove));
    if (v > best) best = v;
    if (best === 1) break;
  }
  return any ? best : 0;
}

/** A game between two levels, as the columns played. */
function playGame(levelOne, levelTwo, random) {
  const board = emptyBoard();
  const moves = [];
  let player = 1;
  for (;;) {
    const col = pickMove(board.map((c) => c.slice()), player, player === 1 ? levelOne : levelTwo, random);
    moves.push(col);
    makeMove(board, col, player);
    if (isWinningState(board, player) || getValidMoves(board).length === 0) return moves;
    player = other(player);
  }
}

/** A random game that lasts at least `min` moves. */
function randomLongGame(min, random) {
  for (;;) {
    const board = emptyBoard();
    const moves = [];
    let player = 1;
    for (;;) {
      const legal = getValidMoves(board);
      if (!legal.length) break;
      const col = legal[Math.floor(random() * legal.length)];
      moves.push(col);
      makeMove(board, col, player);
      if (isWinningState(board, player)) break;
      player = other(player);
    }
    if (moves.length >= min) return moves;
  }
}

function boardAfter(moves) {
  const board = emptyBoard();
  moves.forEach((col, i) => makeMove(board, col, i % 2 === 0 ? 1 : 2));
  return board;
}

describe('game review', () => {
  it('grades late moves as brute force does (before, after, mistake)', () => {
    const random = seededRandom(5);
    let graded = 0;
    let mistakes = 0;
    for (let g = 0; g < 12; g++) {
      const moves = randomLongGame(36, random);
      for (const player of [1, 2]) {
        // Small budgets: only the late moves are compared.
        const review = reviewGame(moves, player, { solverNodes: 500_000, shortRangeDepth: 4, maxLine: 0 });
        for (const m of review.moves) {
          if (m.ply < 30 || m.check !== 'solver') continue;
          const board = boardAfter(moves.slice(0, m.ply));
          const before = bruteValue(board, player);
          makeMove(board, m.column, player);
          const after = isWinningState(board, player) ? 1 : 0 - bruteValue(board, other(player));
          assert.deepEqual([m.before, m.after, m.mistake], [before, after, after < before], `game ${g}, ply ${m.ply}`);
          graded++;
          if (m.mistake) mistakes++;
        }
      }
    }
    assert.ok(graded > 80 && mistakes > 10, `graded ${graded}, mistakes ${mistakes}`);
  });

  it('a short game: walking into the bottom-row open three is a quick loss, with the way out and the forced line', () => {
    // Player One: centre, then left along the bottom row. Player Two stacks on
    // the centre twice, so Player One's third stone makes an open three.
    const moves = [3, 3, 2, 3, 1, 0, 4];
    const review = reviewGame(moves, 2);
    assert.equal(review.outcome, 'lost');
    assert.equal(review.pivot.ply, 3);
    assert.equal(review.pivot.column, 3);
    assert.equal(review.pivot.check, 'short-range');
    assert.equal(review.pivot.lossIn, 2);
    // Blocking either end of the two in a row avoids it.
    assert.deepEqual([...review.pivot.better].sort(), [1, 4]);
    // Player One makes the open three, Player Two blocks one end, Player One wins at the other.
    assert.deepEqual(review.line, [4, 1, 5]);
    assert.equal(review.lineEndsInWin, true);
    // Once the open three is on the board every move loses at once, so the
    // next move isn't a mistake: with the solver kept out, the short-range
    // check sees the quick loss but nothing that avoids it.
    const shortRangeOnly = reviewGame(moves, 2, { solverNodes: 0 });
    const last = shortRangeOnly.moves.at(-1);
    assert.deepEqual([last.ply, last.check, last.lossIn, last.mistake], [5, 'short-range', 1, false]);
    assert.equal(shortRangeOnly.pivot.ply, 3);
    // The winner has nothing to review.
    const winner = reviewGame(moves, 1);
    assert.equal(winner.outcome, 'won');
    assert.equal(winner.pivot, null);
    assert.deepEqual(winner.line, []);
  });

  it('a longer game: the solver finds the move that threw away a win (checked with a fresh solver)', () => {
    // Level 1 (Player One) against level 4. Before move 9 (ply 8) Player One
    // was winning; column 2 lost. A fresh solver with no node limit gives the
    // columns there as [0, 1, -1, 1, -1, 1, 1] for Player One.
    const moves = '35333252222331012110'.split('').map(Number);
    const review = reviewGame(moves, 1);
    assert.equal(review.outcome, 'lost');
    assert.deepEqual(
      [review.pivot.ply, review.pivot.column, review.pivot.check, review.pivot.before, review.pivot.after],
      [8, 2, 'solver', 1, -1],
    );
    assert.ok(review.pivot.better.length > 0);
    for (const col of review.pivot.better) assert.ok([1, 3, 5, 6].includes(col), `column ${col} doesn't win`);
    assert.equal(review.solverFrom, 8);
  });

  it('over games between levels: pivots follow the rule, and solver verdicts agree with a fresh solver', () => {
    const random = seededRandom(9);
    const referee = new Solver({ tableEntries: 1 << 22 });
    referee.nodeLimit = 20_000_000;
    let pivots = 0;
    let givenBack = 0;
    for (const [g, [one, two]] of [[4, 1], [1, 4], [3, 2], [2, 3], [3, 3], [5, 2]].entries()) {
      const moves = playGame(one, two, random);
      for (const player of [1, 2]) {
        const review = reviewGame(moves, player);
        if (g === 0) assert.deepEqual(reviewGame(moves, player), review, 'a review depends only on the moves');
        const mistakes = review.moves.filter((m) => m.mistake);
        if (review.outcome === 'won') {
          assert.equal(review.pivot, null);
          continue;
        }
        if (!review.pivot) {
          // No mistake found, in a drawn game no win thrown away.
          const decisive = review.outcome === 'drew' ? mistakes.filter((m) => m.before === 1) : mistakes;
          assert.equal(decisive.length, 0);
          continue;
        }
        pivots++;
        // The pivot is the last decisive mistake.
        const later = review.moves.filter((m) => m.ply > review.pivot.ply && m.mistake);
        if (review.outcome === 'lost') assert.equal(later.length, 0);
        if (mistakes.some((m) => m.ply < review.pivot.ply)) givenBack++;
        if (review.pivot.check === 'solver') {
          // Independent check of the verdict.
          const p = Position.fromMoves(moves.slice(0, review.pivot.ply).map((c) => c + 1).join(''));
          referee.reset();
          const values = referee.analyze(p, true);
          assert.equal(Math.max(...values.filter((v) => v !== null)), review.pivot.before);
          assert.equal(values[review.pivot.column], review.pivot.after);
          for (const col of review.pivot.better) assert.equal(values[col], review.pivot.before);
        }
        // The line is legal and, if it says so, ends with the opponent's win.
        const board = boardAfter(moves.slice(0, review.pivot.ply + 1));
        let mover = other(player);
        for (const [i, col] of review.line.entries()) {
          assert.ok(isValidMove(board, col));
          makeMove(board, col, mover);
          if (i === review.line.length - 1) assert.equal(isWinningState(board, mover), review.lineEndsInWin);
          mover = other(mover);
        }
      }
    }
    // The sample exercises the rule: several pivots, some after an earlier mistake that was given back.
    assert.ok(pivots >= 4 && givenBack >= 1, `pivots ${pivots}, given back ${givenBack}`);
  });

  it('rejects illegal games', () => {
    assert.throws(() => reviewGame([3, 3, 3, 3, 3, 3, 3], 1));
    assert.throws(() => reviewGame([7], 1));
    // a move after the game was won
    assert.throws(() => reviewGame([0, 1, 0, 1, 0, 1, 0, 1], 1));
  });
});
