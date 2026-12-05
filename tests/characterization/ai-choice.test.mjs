// Characterization: which column the AI picks, with Math.random stubbed.
// Pins the behaviour of the 2023 code; see README.md in this folder.
//
// The AI uses Math.random in two places:
//   1. Picking the search depth for a difficulty level (see the depth table below).
//   2. At level 0 only, skipping each candidate move with probability 0.4.
// A stub returning 0 therefore means "base depth, never skip a move", and a
// stub returning 0.99 means "last depth option, skip every move".

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aiMove, aiSearchDepth, aiEvaluation, workerRequest, gameStatus } from './legacy-adapter.mjs';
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
  // A middle-game position where different search depths choose different columns.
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
  // Slider value "3" with Math.random = 0 searches at depth 3.
  const expected = {
    empty: 3,
    afterCentreOpening: 1,
    mustBlockBottomRow: 3,
    canWinVertically: 2,
    winBeatsBlock: 6,
    mustBlockColumnWithFullLeftColumn: 2,
    midgame: 1,
  };
  for (const [name, column] of Object.entries(expected)) {
    it(`${name} -> column ${column}`, () => {
      assert.equal(pick(name, '3'), column);
    });
  }
});

describe('recorded positions (difficulty 3, randomness disabled)', () => {
  it('the AI picks the recorded column in all 24 positions', () => {
    const actual = goldenPositions.map(({ rows, player }) =>
      aiMove(board(...rows), { player, other: 3 - player, level: '3', random: NO_RANDOMNESS }));
    assert.deepEqual(actual, goldenPositions.map((p) => p.move));
  });

  it('the evaluation function gives the recorded score in all 24 positions', () => {
    goldenPositions.forEach(({ rows, player, score }, i) => {
      const actual = aiEvaluation(board(...rows), { player, other: 3 - player });
      assert.ok(Math.abs(actual - score) < 1e-9, `position ${i}: expected ${score}, got ${actual}`);
    });
  });
});

describe('evaluation function', () => {
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);

  it('a win scores +1000 and a loss -1000', () => {
    const p1Won = board('.......', '.......', '.......', '.......', '222....', '1111...');
    assert.equal(aiEvaluation(p1Won, { player: 1, other: 2 }), 1000);
    assert.equal(aiEvaluation(p1Won, { player: 2, other: 1 }), -1000);
  });

  it('threats along rows count 1x', () => {
    // A lone pair on the bottom row matches "pp0", "0pp" and "0pp0": 0.1 + 0.1 + 0.5.
    const rowPair = board('.......', '.......', '.......', '.......', '.......', '.22....');
    close(aiEvaluation(rowPair, { player: 2, other: 1 }), 0.7);
    // An open three adds "ppp0" + "0ppp" + 20 x "0ppp0" = 22, plus the pair patterns 0.2.
    const rowThree = board('.......', '.......', '.......', '.......', '.......', '.222...');
    close(aiEvaluation(rowThree, { player: 2, other: 1 }), 22.2);
  });

  it('threats in a column count 0.2x, for both players', () => {
    // A pair in a column matches only "0pp": 0.1 x 0.2.
    const columnPair = board('.......', '.......', '.......', '.......', '.2.....', '.2.....');
    close(aiEvaluation(columnPair, { player: 2, other: 1 }), 0.02);
    // A three in a column matches "0ppp" and "0pp": 1.1 x 0.2.
    const columnThree = board('.......', '.......', '.......', '.2.....', '.2.....', '.2.....');
    close(aiEvaluation(columnThree, { player: 2, other: 1 }), 0.22);
    close(aiEvaluation(columnThree, { player: 1, other: 2 }), -0.22);
  });

  it('the 0.0.0 pattern counts 0.5 for both players', () => {
    // "0202011": P2 has "2.2" (0.1) and "0.2.2.0" (0.5); P1 has "011" (0.1).
    const gapped = board('.......', '.......', '.......', '.......', '.......', '.2.2.11');
    close(aiEvaluation(gapped, { player: 2, other: 1 }), 0.5);
    close(aiEvaluation(gapped, { player: 1, other: 2 }), -0.5);
  });

  it('open three on the bottom row', () => {
    const openThree = board('.......', '.......', '.......', '.......', '.2.2...', '.111.2.');
    close(aiEvaluation(openThree, { player: 1, other: 2 }), 21.6);
    close(aiEvaluation(openThree, { player: 2, other: 1 }), -21.6);
  });

  it('is symmetric: swapping players negates the score, in every test position', () => {
    const boards = [
      ...Object.values(positions),
      ...goldenPositions.map(({ rows }) => board(...rows)),
    ];
    for (const game of boards) {
      close(aiEvaluation(game, { player: 1, other: 2 }), -aiEvaluation(game, { player: 2, other: 1 }));
    }
  });
});

describe('opening move', () => {
  // Randomness only chooses the search depth (levels 1-5) or skips moves (level 0),
  // so checking every depth covers every difficulty level and the hint.
  for (const depth of [1, 2, 3, 4, 5]) {
    it(`opens in the centre column when searching at depth ${depth}`, () => {
      assert.equal(aiMove(emptyBoard(), { player: 1, other: 2, level: String(depth), random: NO_RANDOMNESS }), 3);
    });
  }

  it('every difficulty level and the hint can only reach depths 1-5', () => {
    for (const level of ['1', '2', '3', '4', '5', 1, 5]) {
      for (const r of [0, 0.34, 0.5, 0.67, 0.99]) {
        const depth = aiSearchDepth(positions.fullDraw, { level, random: () => r });
        assert.ok(depth >= 1 && depth <= 5, `level ${JSON.stringify(level)} chose depth ${depth}`);
      }
    }
  });

  it('level 0 opens in the centre whenever column 3 is not skipped (all 64 skip patterns of the other columns)', () => {
    // Math.random is called once to choose the depth, then once per column (0-6) to decide on a skip.
    for (let mask = 0; mask < 128; mask++) {
      if ((mask >> 3) & 1) continue; // column 3 skipped: a deliberate bad move, any column may follow
      const values = [0, ...[0, 1, 2, 3, 4, 5, 6].map((col) => ((mask >> col) & 1 ? 0.99 : 0))];
      let call = 0;
      const move = aiMove(emptyBoard(), { player: 1, other: 2, level: '0', random: () => values[call++] });
      assert.equal(call, 8, 'Math.random calls');
      assert.equal(move, 3, `skip mask ${mask.toString(2).padStart(7, '0')}`);
    }
  });
});

describe('difficulty levels', () => {
  // The slider sends "0".."5" as strings; the initial value is the number 1; hints send the number 5.
  // Depth options are [level, level + 1 (if level < 5), level - 1 (if level > 1)], one chosen at random.
  // Level 0 always searches at depth 2 and makes deliberate bad moves.
  const depthOptions = [
    ['0', [2]],
    ['1', [1, 2]],
    ['2', [1, 2, 3]],
    ['3', [2, 3, 4]],
    ['4', [3, 4, 5]],
    ['5', [4, 5]],
    [1, [1, 2]],
    [5, [4, 5]],
  ];
  for (const [level, depths] of depthOptions) {
    it(`level ${JSON.stringify(level)} searches at depth ${depths.join(' or ')}`, () => {
      const seen = new Set();
      for (const r of [0, 0.34, 0.5, 0.67, 0.99]) {
        seen.add(aiSearchDepth(positions.fullDraw, { level, random: () => r }));
      }
      assert.deepEqual([...seen].sort((a, b) => a - b), depths);
      assert.equal(aiSearchDepth(positions.fullDraw, { level, random: NO_RANDOMNESS }), level === '0' ? 2 : Number(level));
    });
  }

  it('midgame position: column chosen at each level with randomness disabled', () => {
    const chosen = Object.fromEntries(['0', '1', '2', '3', '4', '5'].map((level) => [level, pick('midgame', level)]));
    assert.deepEqual(chosen, { 0: 4, 1: 1, 2: 4, 3: 1, 4: 2, 5: 2 });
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

describe('level 0 bad moves', () => {
  it('with no skipped moves, level 0 still takes an immediate win', () => {
    assert.equal(pick('canWinVertically', '0', NO_RANDOMNESS), 2);
  });

  it('a move is skipped when floor(Math.random() * 10) > 5, i.e. 40% of the time', () => {
    assert.equal(pick('canWinVertically', '0', () => 0.59), 2);
    assert.equal(pick('canWinVertically', '0', () => 0.6), 0);
  });

  it('when every move is skipped it plays the leftmost legal column, even over a win or a needed block', () => {
    assert.equal(pick('canWinVertically', '0', ALWAYS_HIGH), 0);
    assert.equal(pick('mustBlockColumnWithFullLeftColumn', '0', ALWAYS_HIGH), 1);
  });

  it('levels 1-5 never skip moves', () => {
    for (const level of ['1', '2', '3', '4', '5']) {
      assert.equal(pick('canWinVertically', level, ALWAYS_HIGH), 2, `level ${level}`);
    }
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
