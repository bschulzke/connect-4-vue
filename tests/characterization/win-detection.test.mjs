// Characterization: win and draw detection, as the UI reports it.
// Pins the behaviour of the 2023 code; see README.md in this folder.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { gameStatus, workerIsWinningState, landingRow, isValidMove } from './legacy-adapter.mjs';
import {
  board,
  emptyBoard,
  allWinningLines,
  referenceWinner,
  seededRandom,
  randomPlayedBoard,
} from './boards.mjs';

const NO_RESULT = { p1Wins: false, p2Wins: false, tied: false, gameOver: false, victoryText: '' };
const P1_WINS = { p1Wins: true, p2Wins: false, tied: false, gameOver: true, victoryText: 'Player One wins!' };
const P2_WINS = { p1Wins: false, p2Wins: true, tied: false, gameOver: true, victoryText: 'Player Two wins!' };

describe('win detection: named positions', () => {
  const cases = [
    ['empty board', NO_RESULT, board('.......', '.......', '.......', '.......', '.......', '.......')],

    // Horizontal
    ['horizontal, bottom-left corner', P1_WINS,
      board('.......', '.......', '.......', '.......', '222....', '1111...')],
    ['horizontal, bottom-right edge', P2_WINS,
      board('.......', '.......', '.......', '.......', '...111.', '1112222')],
    ['horizontal, top row against right edge', P1_WINS,
      board('...1111', '...2122', '...1211', '...2122', '...1211', '..22122')],
    ['horizontal three in a row is not a win', NO_RESULT,
      board('.......', '.......', '.......', '.......', '....22.', '.111...')],
    ['horizontal four broken by opponent is not a win', NO_RESULT,
      board('.......', '.......', '.......', '.......', '...2...', '1121122')],

    // Vertical
    ['vertical, left edge from the bottom', P1_WINS,
      board('.......', '.......', '1......', '1......', '1......', '1222...')],
    ['vertical, right edge reaching the top row', P2_WINS,
      board('......2', '......2', '......2', '......2', '.....11', '....111')],
    ['vertical three is not a win', NO_RESULT,
      board('.......', '.......', '.......', '...1...', '...1...', '..21222')],

    // Diagonal going down to the right (\)
    ['diagonal \\ from top-left corner', P1_WINS,
      board('1......', '11.....', '211....', '2121...', '2221...', '1222...')],
    ['diagonal \\ ending in bottom-right corner', P2_WINS,
      board('.......', '.......', '...2...', '...12..', '...112.', '..11212')],

    // Diagonal going up to the right (/)
    ['diagonal / from bottom-left corner', P1_WINS,
      board('.......', '.......', '...1...', '..12...', '.122...', '1212...')],
    ['diagonal / reaching top-right corner', P2_WINS,
      board('......2', '.....22', '....222', '...2111', '...1121', '...1112')],
    ['diagonal three is not a win', NO_RESULT,
      board('.......', '.......', '.......', '..1....', '.12....', '122....')],

    // Full board
    ['full board with no four in a row is a draw', { p1Wins: false, p2Wins: false, tied: true, gameOver: true, victoryText: "Cat's game!" },
      board('1122112', '2211221', '1122112', '2211221', '1122112', '2211221')],
    ['full board where the last piece makes four reports the win, not a draw',
      { p1Wins: true, p2Wins: false, tied: true, gameOver: true, victoryText: 'Player One wins!' },
      board('1121111', '2211221', '1122112', '2211221', '1122112', '2211221')],
  ];

  for (const [name, expected, game] of cases) {
    it(name, () => {
      assert.deepEqual(gameStatus(game), expected);
    });
  }
});

describe('win detection: every possible line', () => {
  const lines = allWinningLines();

  it('there are 69 distinct lines of four on a 7x6 board', () => {
    const counts = {};
    for (const l of lines) (counts[l.kind] ??= []).push(l);
    assert.equal(lines.length, 69);
    assert.equal(counts.horizontal.length, 24);
    assert.equal(counts.vertical.length, 21);
    assert.equal(counts['diagonal down-right'].length, 12);
    assert.equal(counts['diagonal up-right'].length, 12);
  });

  for (const player of [1, 2]) {
    it(`each line of four is a win for player ${player}, in the UI and in the worker`, () => {
      for (const { kind, cells } of lines) {
        const game = emptyBoard();
        for (const [c, r] of cells) game[c][r] = player;
        const status = gameStatus(game);
        const where = `${kind} ${JSON.stringify(cells)}`;
        assert.equal(player === 1 ? status.p1Wins : status.p2Wins, true, `UI missed ${where}`);
        assert.equal(player === 1 ? status.p2Wins : status.p1Wins, false, `UI credited the wrong player for ${where}`);
        assert.equal(workerIsWinningState(game, player), true, `worker missed ${where}`);
      }
    });
  }

  it('removing any one piece from a line of four leaves no win', () => {
    for (const { kind, cells } of lines) {
      for (let skip = 0; skip < 4; skip++) {
        const game = emptyBoard();
        cells.forEach(([c, r], i) => {
          if (i !== skip) game[c][r] = 1;
        });
        assert.deepEqual(gameStatus(game), NO_RESULT, `${kind} ${JSON.stringify(cells)} without piece ${skip}`);
      }
    }
  });
});

describe('win detection: agrees with a reference implementation', () => {
  it('UI and worker match a plain line-by-line check on 2,000 seeded random games', () => {
    const rand = seededRandom(20231207);
    let wins = 0;
    for (let i = 0; i < 2000; i++) {
      const game = randomPlayedBoard(rand, Math.floor(rand() * 43));
      const status = gameStatus(game);
      for (const player of [1, 2]) {
        const expected = referenceWinner(game, player);
        if (expected) wins++;
        assert.equal(player === 1 ? status.p1Wins : status.p2Wins, expected, `game ${i}, player ${player}`);
        assert.equal(workerIsWinningState(game, player), expected, `worker, game ${i}, player ${player}`);
      }
    }
    // Guard against a generator that never produces wins.
    assert.ok(wins > 500, `expected plenty of winning positions, got ${wins}`);
  });
});

describe('dropping pieces', () => {
  const game = board('.......', '.......', '2......', '1......', '2......', '1..1...');
  game[6] = [2, 1, 2, 1, 2, 1]; // full column

  it('a piece lands in the lowest empty row (row 5 is the bottom)', () => {
    assert.equal(landingRow(game, 1), 5);
    assert.equal(landingRow(game, 3), 4);
    assert.equal(landingRow(game, 0), 1);
  });

  it('a full column has no landing row and is not a valid move', () => {
    assert.equal(landingRow(game, 6), undefined);
    assert.equal(isValidMove(game, 6), false);
  });

  it('a column with space is a valid move', () => {
    for (const col of [0, 1, 2, 3, 4, 5]) assert.equal(isValidMove(game, col), true);
  });
});
