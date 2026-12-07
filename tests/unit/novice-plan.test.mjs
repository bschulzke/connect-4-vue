// The simplest plan a beginner tries: start in the centre and extend a line
// along the bottom row, one way, for three moves; then complete four at
// either end. With both ends open, three in a row is two threats, so the
// defence has to come before the third stone. (Ben found that, in December
// 2026, this beat levels 0 and 1 in four moves 69% and 88% of the time.)
//
// Targets: it should still work against level 0 sometimes (beginners fall for
// it), rarely against level 1, very rarely against level 2 (only on a hasty
// turn), and never from level 3 up.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { pickMove } from '../../src/ai/levels.ts';
import { cloneBoard, emptyBoard, isValidMove, isWinningState, makeMove } from '../../src/game/board.ts';

function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whether the plan (centre, then `step` along the bottom row twice, then finish) wins in four moves. */
function planWins(level, step, random) {
  const board = emptyBoard();
  const plan = [3, 3 + step, 3 + 2 * step];
  for (let turn = 0; turn < 4; turn++) {
    let col = plan[turn];
    if (turn === 3) {
      col = [3 + 3 * step, 3 - step].find((c) => {
        if (c < 0 || c > 6 || !isValidMove(board, c)) return false;
        const next = cloneBoard(board);
        makeMove(next, c, 1);
        return isWinningState(next, 1);
      });
    }
    // The plan only goes ahead on the bottom row; anything else means it was stopped.
    if (col === undefined || board[col][5] !== 0) return false;
    makeMove(board, col, 1);
    if (isWinningState(board, 1)) return true;
    const reply = pickMove(cloneBoard(board), 2, level, random);
    makeMove(board, reply, 2);
    if (isWinningState(board, 2)) return false;
  }
  return false;
}

function rate(level, games, seed) {
  const random = seededRandom(seed);
  let wins = 0;
  for (let i = 0; i < games; i++) if (planWins(level, i % 2 === 0 ? -1 : 1, random)) wins++;
  return wins / games;
}

describe('the centre-and-extend plan', () => {
  it('works against level 0 sometimes (20-50% of 400 games)', () => {
    const r = rate(0, 400, 1);
    assert.ok(r >= 0.2 && r <= 0.5, `level 0: ${r}`);
  });

  it('works against level 1 rarely (at most 15% of 400 games)', () => {
    const r = rate(1, 400, 2);
    assert.ok(r <= 0.15, `level 1: ${r}`);
  });

  it('works against level 2 very rarely (at most 5% of 400 games)', () => {
    const r = rate(2, 400, 12);
    assert.ok(r <= 0.05, `level 2: ${r}`);
  });

  it('never works from level 3 up', () => {
    for (const [level, games] of [
      [3, 100],
      [4, 40],
      [5, 20],
    ]) {
      assert.equal(rate(level, games, 10 + level), 0, `level ${level}`);
    }
  });
});
