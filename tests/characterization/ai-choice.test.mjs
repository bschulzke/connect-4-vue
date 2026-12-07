// Characterization: which column the AI picks, with Math.random stubbed.
// Pins the AI as rebuilt in December 2026 (src/ai/levels.ts); see README.md
// in this folder for what changed from the 2023 code.
//
// Every random choice the AI makes takes its "best" branch when Math.random
// returns 0, so a stub returning 0 means "no deliberate mistakes", and a stub
// returning 0.99 means "every mistake the level allows": levels 0 and 1 miss
// what they can miss and choose from the far end of their preferences.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aiMove, workerRequest, gameStatus } from './adapter.mjs';
import { board, emptyBoard } from './boards.mjs';
import { goldenPositions } from './golden-positions.mjs';

const NO_RANDOMNESS = () => 0;
const ALWAYS_HIGH = () => 0.99;

// Positions. P1 moves first, so the side to move is P1 when the counts are equal.
const positions = {
  empty: emptyBoard(),
  afterCentreOpening: board(
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '...1...'),
  // P1 threatens to complete the bottom row in column 3.
  mustBlockBottomRow: board(
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '111.22.'),
  // P2 can complete column 2.
  canWinVertically: board(
    '.......',
    '.......',
    '.......',
    '..2....',
    '..21...',
    '1.21.1.'),
  // P2 can win in column 6; P1 also threatens column 3. Winning comes first.
  winBeatsBlock: board(
    '.......',
    '.......',
    '.......',
    '......2',
    '.1....2',
    '.11.1.2'),
  // P2 threatens column 2; column 0 is full.
  mustBlockColumnWithFullLeftColumn: board(
    '1......',
    '2......',
    '1......',
    '2.2....',
    '1.21...',
    '2.21.1.'),
  // A middle-game position where different levels choose different columns.
  midgame: board(
    '.......',
    '.......',
    '...2...',
    '..21...',
    '..121..',
    '.21212.'),
  fullDraw: board('1122112', '2211221', '1122112', '2211221', '1122112', '2211221'),
};

function sideToMove(game) {
  const cells = game.flat();
  const ones = cells.filter((x) => x === 1).length;
  const twos = cells.filter((x) => x === 2).length;
  return ones === twos ? { player: 1, other: 2 } : { player: 2, other: 1 };
}

function pick(name, level, random = NO_RANDOMNESS) {
  return aiMove(positions[name], { ...sideToMove(positions[name]), level, random });
}

it('test positions are legal and not already decided', () => {
  for (const [name, game] of Object.entries(positions)) {
    if (name === 'fullDraw') continue;
    assert.equal(gameStatus(game).gameOver, false, name);
  }
});

describe('AI choice at difficulty 3, randomness disabled', () => {
  // Re-recorded for the AI overhaul: afterCentreOpening 1 -> 2, midgame 1 -> 4.
  const expected = {
    empty: 3,
    afterCentreOpening: 2,
    mustBlockBottomRow: 3,
    canWinVertically: 2,
    winBeatsBlock: 6,
    mustBlockColumnWithFullLeftColumn: 2,
    midgame: 4,
  };
  for (const [name, column] of Object.entries(expected)) {
    it(`${name} -> column ${column}`, () => {
      assert.equal(pick(name, '3'), column);
    });
  }
});

describe('recorded positions (randomness disabled)', () => {
  it('the AI picks the recorded column at every level in all 24 positions', () => {
    const levels = ['0', '1', '2', '3', '4', '5'];
    const actual = goldenPositions.map(({ rows, player }) =>
      levels.map((level) => aiMove(board(...rows), { player, level, random: NO_RANDOMNESS })));
    assert.deepEqual(actual, goldenPositions.map((p) => p.moves));
  });
});

describe('opening move', () => {
  it('every level and the hint open in the centre with randomness disabled', () => {
    for (const level of ['0', '1', '2', '3', '4', '5', 1, 5]) {
      assert.equal(aiMove(emptyBoard(), { player: 1, level, random: NO_RANDOMNESS }), 3, `level ${JSON.stringify(level)}`);
    }
  });

  it('levels 3-5 and the hint open in the centre whatever the randomness', () => {
    for (const level of ['3', '4', '5', 5]) {
      for (const r of [0, 0.34, 0.5, 0.67, 0.99]) {
        assert.equal(aiMove(emptyBoard(), { player: 1, level, random: () => r }), 3, `level ${JSON.stringify(level)}, random ${r}`);
      }
    }
  });

  it('levels 0-2 can open elsewhere when they make a deliberate mistake', () => {
    for (const level of ['0', '1', '2']) {
      assert.notEqual(aiMove(emptyBoard(), { player: 1, level, random: ALWAYS_HIGH }), 3, `level ${level}`);
    }
  });
});

describe('difficulty levels', () => {
  // The slider sends "0".."5" as strings; the initial value is the number 1; hints send the number 5.
  it('midgame position: column chosen at each level with randomness disabled', () => {
    const chosen = Object.fromEntries(['0', '1', '2', '3', '4', '5'].map((level) => [level, pick('midgame', level)]));
    assert.deepEqual(chosen, { 0: 2, 1: 2, 2: 1, 3: 4, 4: 4, 5: 2 });
  });

  it('initial numeric level 1 behaves like slider value "1"', () => {
    assert.equal(pick('midgame', 1), pick('midgame', '1'));
    assert.equal(pick('midgame', 1, ALWAYS_HIGH), pick('midgame', '1', ALWAYS_HIGH));
  });

  it('hint (level 5, randomness disabled) suggests these columns', () => {
    assert.equal(pick('afterCentreOpening', 5), 3);
    assert.equal(pick('midgame', 5), 2);
    assert.equal(pick('canWinVertically', 5), 2);
  });
});

describe('deliberate mistakes', () => {
  it('with randomness disabled, levels 0 and 1 take an immediate win and block', () => {
    for (const level of ['0', '1']) {
      assert.equal(pick('canWinVertically', level), 2, `level ${level} wins`);
      assert.equal(pick('mustBlockBottomRow', level), 3, `level ${level} blocks a row`);
      assert.equal(pick('mustBlockColumnWithFullLeftColumn', level), 2, `level ${level} blocks a column`);
    }
  });

  it('level 0 notices a vertical win when Math.random is below 0.6, and misses it otherwise', () => {
    assert.equal(pick('canWinVertically', '0', () => 0.59), 2);
    assert.notEqual(pick('canWinVertically', '0', ALWAYS_HIGH), 2);
  });

  it('making every mistake, level 0 misses the win and both blocks, and level 1 misses the row block', () => {
    // Re-recorded for the novice fix (branch fix/novice-open-three): column block at level 0 1 -> 6;
    // level 1 now pinned on the row block (it plays 1, not 3) instead of the column block.
    assert.equal(pick('canWinVertically', '0', ALWAYS_HIGH), 6);
    assert.equal(pick('mustBlockBottomRow', '0', ALWAYS_HIGH), 0);
    assert.equal(pick('mustBlockColumnWithFullLeftColumn', '0', ALWAYS_HIGH), 6);
    assert.equal(pick('mustBlockBottomRow', '1', ALWAYS_HIGH), 1);
  });

  it('levels 3-5 never miss a win or a block', () => {
    for (const level of ['3', '4', '5']) {
      for (const random of [NO_RANDOMNESS, () => 0.5, ALWAYS_HIGH]) {
        assert.equal(pick('canWinVertically', level, random), 2, `level ${level}`);
        assert.equal(pick('winBeatsBlock', level, random), 6, `level ${level}`);
        assert.equal(pick('mustBlockBottomRow', level, random), 3, `level ${level}`);
        assert.equal(pick('mustBlockColumnWithFullLeftColumn', level, random), 2, `level ${level}`);
      }
    }
  });

  // Level 2 is the bridge from the novices (level 2 bridge, December 2026): a
  // quarter of its turns are hasty, played as level 1 plays. Math.random below
  // 0.75 means a careful turn.
  it('level 2 never misses a win or a block on a careful turn', () => {
    for (const random of [NO_RANDOMNESS, () => 0.5, () => 0.74]) {
      assert.equal(pick('canWinVertically', '2', random), 2);
      assert.equal(pick('winBeatsBlock', '2', random), 6);
      assert.equal(pick('mustBlockBottomRow', '2', random), 3);
      assert.equal(pick('mustBlockColumnWithFullLeftColumn', '2', random), 2);
    }
  });

  it('level 2, on a hasty turn making every mistake, plays as level 1 does and misses the row block', () => {
    for (const name of Object.keys(positions)) {
      assert.equal(pick(name, '2', ALWAYS_HIGH), pick(name, '1', ALWAYS_HIGH), name);
    }
    assert.equal(pick('mustBlockBottomRow', '2', ALWAYS_HIGH), 1);
  });
});

describe('worker message protocol', () => {
  // The component posts [validMoves, board, playerNumber, otherPlayerNumber, level]
  // and the worker posts back a single column index.
  const allColumns = [0, 1, 2, 3, 4, 5, 6];

  it('replies once, with the same column as the search', async () => {
    const { replies } = await workerRequest([allColumns, positions.midgame, 2, 1, '3'], { random: NO_RANDOMNESS });
    assert.deepEqual(replies, [pick('midgame', '3')]);
  });

  it('ignores the validMoves element of the message', async () => {
    const { replies } = await workerRequest([[], positions.midgame, 2, 1, '3'], { random: NO_RANDOMNESS });
    assert.deepEqual(replies, [pick('midgame', '3')]);
  });

  it('replies undefined when the board is full', async () => {
    const { replies } = await workerRequest([[], positions.fullDraw, 1, 2, '3'], { random: NO_RANDOMNESS });
    assert.deepEqual(replies, [undefined]);
  });

  it('waits about 500 ms before replying', async () => {
    const { replies, elapsedMs } = await workerRequest([allColumns, positions.mustBlockBottomRow, 2, 1, '1'], {
      random: NO_RANDOMNESS,
      realTimers: true,
    });
    assert.deepEqual(replies, [3]);
    assert.ok(elapsedMs >= 490, `replied after ${elapsedMs.toFixed(0)} ms`);
  });
});
