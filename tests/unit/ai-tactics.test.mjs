// At every difficulty from 1 to 5 the AI takes an immediate win and blocks
// an immediate loss. Level 0 is left out: it skips moves on purpose (see
// tests/characterization/README.md).
//
// Each level searches one of up to three depths, chosen with Math.random
// ([base, base + 1, base - 1] where they exist). random = 0, 0.5 and 0.99
// between them pick every option for every level.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { AlphaBetaPlayer } from '../../src/ai/alphaBeta.ts';
import { cloneBoard, getRowForMove, isWinningState, makeMove } from '../../src/game/board.ts';
import { board } from '../characterization/boards.mjs';

const LEVELS = [1, 2, 3, 4, 5];
const RANDOM_VALUES = [0, 0.5, 0.99];

const wins = {
  'horizontal, player one to move': {
    player: 1,
    position: board(
      '.......',
      '.......',
      '.......',
      '.......',
      '.....2.',
      '.111.22'),
    winningMoves: [0, 4],
  },
  'vertical, player two to move': {
    player: 2,
    position: board(
      '.......',
      '.......',
      '.......',
      '..2....',
      '..2....',
      '1121..1'),
    winningMoves: [2],
  },
  'diagonal, player one to move': {
    player: 1,
    position: board(
      '.......',
      '.......',
      '.......',
      '..12...',
      '.121...',
      '1212..2'),
    winningMoves: [3],
  },
};

const blocks = {
  'horizontal threat, player two to move': {
    player: 2,
    position: board(
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '111..22'),
    blockingMove: 3,
  },
  'vertical threat, player one to move': {
    player: 1,
    position: board(
      '.......',
      '.......',
      '.......',
      '....2..',
      '....2..',
      '11..2.1'),
    blockingMove: 4,
  },
  'diagonal threat, player two to move': {
    player: 2,
    position: board(
      '.......',
      '.......',
      '.......',
      '..12...',
      '.121...',
      '1212...'),
    blockingMove: 3,
  },
};

function aiMove(position, player, level, random) {
  return new AlphaBetaPlayer(player, 3 - player, level, () => random).getAlphaBetaMove(cloneBoard(position));
}

describe('position sanity checks', () => {
  for (const [name, { player, position, winningMoves }] of Object.entries(wins)) {
    it(`win: ${name}`, () => {
      assert.ok(!isWinningState(position, 1) && !isWinningState(position, 2));
      for (let col = 0; col < 7; col++) {
        const after = cloneBoard(position);
        makeMove(after, col, player);
        assert.equal(isWinningState(after, player), winningMoves.includes(col), `column ${col}`);
      }
    });
  }
  for (const [name, { player, position, blockingMove }] of Object.entries(blocks)) {
    it(`block: ${name}`, () => {
      const opponent = 3 - player;
      assert.ok(!isWinningState(position, 1) && !isWinningState(position, 2));
      for (let col = 0; col < 7; col++) {
        const after = cloneBoard(position);
        makeMove(after, col, opponent);
        assert.equal(isWinningState(after, opponent), col === blockingMove, `column ${col}`);
        // The mover cannot win immediately, so blocking is the only good move.
        const own = cloneBoard(position);
        makeMove(own, col, player);
        assert.ok(!isWinningState(own, player));
      }
      assert.notEqual(getRowForMove(position, blockingMove), undefined);
    });
  }
});

for (const level of LEVELS) {
  describe(`level ${level}`, () => {
    for (const random of RANDOM_VALUES) {
      for (const [name, { player, position, winningMoves }] of Object.entries(wins)) {
        it(`takes the win (${name}), random ${random}`, () => {
          assert.ok(winningMoves.includes(aiMove(position, player, level, random)));
        });
      }
      for (const [name, { player, position, blockingMove }] of Object.entries(blocks)) {
        it(`blocks (${name}), random ${random}`, () => {
          assert.equal(aiMove(position, player, level, random), blockingMove);
        });
      }
    }
    it('handles the level as the slider sends it (a string)', () => {
      const { player, position, blockingMove } = blocks['horizontal threat, player two to move'];
      assert.equal(aiMove(position, player, String(level), 0), blockingMove);
    });
  });
}
