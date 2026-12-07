// From difficulty 3 up, the AI always takes an immediate win and blocks an
// immediate loss, whatever Math.random returns; level 2 does on its careful
// turns (three in four), and on hasty ones plays as level 1. Levels 0 and 1 play like
// novices and can miss either on purpose (see src/ai/levels.ts); with
// Math.random = 0 they make no deliberate mistakes, so they must find these
// too. The positions cover rows, columns and diagonals.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { pickMove } from '../../src/ai/levels.ts';
import { cloneBoard, getRowForMove, isWinningState, makeMove } from '../../src/game/board.ts';
import { board } from '../characterization/boards.mjs';

const LEVELS = [3, 4, 5];
const RANDOM_VALUES = [0, 0.5, 0.99];
// Level 2 plays a hasty, level-1-style move when Math.random is 0.75 or more.
const CAREFUL_LEVEL_2 = [0, 0.5, 0.74];
const NOVICE_LEVELS = [0, 1];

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
  return pickMove(cloneBoard(position), player, level, () => random);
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

for (const level of NOVICE_LEVELS) {
  describe(`level ${level}, no deliberate mistakes (random 0)`, () => {
    for (const [name, { player, position, winningMoves }] of Object.entries(wins)) {
      it(`takes the win (${name})`, () => {
        assert.ok(winningMoves.includes(aiMove(position, player, level, 0)));
      });
    }
    for (const [name, { player, position, blockingMove }] of Object.entries(blocks)) {
      it(`blocks (${name})`, () => {
        assert.equal(aiMove(position, player, level, 0), blockingMove);
      });
    }
  });
}

describe('level 2, careful turns', () => {
  for (const random of CAREFUL_LEVEL_2) {
    for (const [name, { player, position, winningMoves }] of Object.entries(wins)) {
      it(`takes the win (${name}), random ${random}`, () => {
        assert.ok(winningMoves.includes(aiMove(position, player, 2, random)));
      });
    }
    for (const [name, { player, position, blockingMove }] of Object.entries(blocks)) {
      it(`blocks (${name}), random ${random}`, () => {
        assert.equal(aiMove(position, player, 2, random), blockingMove);
      });
    }
  }
});
