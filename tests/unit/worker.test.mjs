// The worker replies to the component's message with a legal move.
//
// Most checks call the worker's handler (src/ai/chooseMove.ts) directly with
// the delay skipped and real Math.random. One goes through the worker entry
// (src/ai/agent.worker.ts) with stand-ins for the worker globals, including
// the real ~500 ms delay.

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

import { chooseMove } from '../../src/ai/chooseMove.ts';
import { cloneBoard, emptyBoard, getValidMoves, isFull, isWinningState, makeMove } from '../../src/game/board.ts';

/** Small seeded generator (mulberry32) so the sampled positions are the same every run. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Positions from random games that are still in progress, with the side to move. */
function samplePositions(count, seed) {
  const rand = seeded(seed);
  const positions = [];
  while (positions.length < count) {
    let board = emptyBoard();
    let player = 1;
    const stopAfter = Math.floor(rand() * 40);
    for (let ply = 0; ply < stopAfter; ply++) {
      const moves = getValidMoves(board);
      const next = cloneBoard(board);
      makeMove(next, moves[Math.floor(rand() * moves.length)], player);
      // Stop before a move that ends the game, so every position is still in progress.
      if (isWinningState(next, player) || isFull(next)) break;
      board = next;
      player = 3 - player;
    }
    positions.push({ board, player });
  }
  return positions;
}

async function ask(message, options = {}) {
  const replies = [];
  await chooseMove(message, { post: (move) => replies.push(move), delay: async () => {}, ...options });
  return replies;
}

function assertLegal(board, move) {
  assert.ok(Number.isInteger(move), `expected a column, got ${move}`);
  assert.ok(move >= 0 && move < 7, `column ${move} is off the board`);
  assert.equal(board[move][0], 0, `column ${move} is full`);
}

describe('worker handler', () => {
  const positions = samplePositions(12, 2026);

  for (const level of ['0', '1', '2', '3', 5]) {
    it(`replies once with a legal move at level ${JSON.stringify(level)}`, async () => {
      for (const { board, player } of positions) {
        const replies = await ask([getValidMoves(board), cloneBoard(board), player, 3 - player, level]);
        assert.equal(replies.length, 1);
        assertLegal(board, replies[0]);
      }
    });
  }

  it('plays the only open column on a nearly full board', async () => {
    // Columns 0-5 full with no four in a row; column 6 empty.
    const board = [
      [1, 1, 2, 2, 1, 1],
      [2, 2, 1, 1, 2, 2],
      [1, 1, 2, 2, 1, 1],
      [2, 2, 1, 1, 2, 2],
      [1, 1, 2, 2, 1, 1],
      [2, 2, 1, 1, 2, 2],
      [0, 0, 0, 0, 0, 0],
    ];
    assert.ok(!isWinningState(board, 1) && !isWinningState(board, 2));
    for (const level of ['0', 3]) {
      assert.deepEqual(await ask([[6], board, 1, 2, level]), [6]);
    }
  });
});

describe('worker entry (agent.worker.ts)', () => {
  const posted = [];

  before(async () => {
    globalThis.self = {};
    globalThis.postMessage = (move) => posted.push(move);
    await import('../../src/ai/agent.worker.ts');
  });

  it('handles a message event and posts a legal move after the delay', async () => {
    const board = emptyBoard();
    makeMove(board, 3, 1);
    const started = performance.now();
    globalThis.self.onmessage({ data: [getValidMoves(board), board, 2, 1, '2'] });
    while (posted.length === 0) {
      assert.ok(performance.now() - started < 30_000, 'no reply within 30 s');
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.ok(performance.now() - started >= 450, 'replied before the ~500 ms delay');
    assert.equal(posted.length, 1);
    assertLegal(board, posted[0]);
  });
});
