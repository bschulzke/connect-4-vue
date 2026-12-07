// The difficulty levels (src/ai/levels.ts) and the search they use
// (src/ai/search.ts): level 5 plays perfectly once the solver can settle the
// position, searching levels find forced wins, and the novice levels notice
// some kinds of line more often than others, as designed.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Position, WIDTH } from '../../src/ai/bitboard.ts';
import { pickMove, LEVELS } from '../../src/ai/levels.ts';
import { Search, WIN, evaluate } from '../../src/ai/search.ts';
import { Solver } from '../../src/ai/solver.ts';
import { cloneBoard, emptyBoard, isValidMove, isWinningState, makeMove } from '../../src/game/board.ts';
import { board } from '../characterization/boards.mjs';

function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random positions with `stones` stones where the mover can't win at once. */
function randomPositions(count, stones, seed) {
  const random = seededRandom(seed);
  const found = [];
  while (found.length < count) {
    const b = emptyBoard();
    let player = 1;
    let ok = true;
    for (let i = 0; i < stones && ok; i++) {
      const legal = [...Array(WIDTH).keys()].filter((c) => isValidMove(b, c));
      makeMove(b, legal[Math.floor(random() * legal.length)], player);
      if (isWinningState(b, player)) ok = false;
      player = 3 - player;
    }
    if (ok && !Position.fromBoard(b, player).canWinNext()) found.push({ board: b, player });
  }
  return found;
}

const mirror = (b) => b.slice().reverse().map((col) => col.slice());

describe('level 5', () => {
  it('keeps the best game-theoretic result in 32 positions of 14-20 stones, at any randomness', () => {
    const referee = new Solver({ tableEntries: 1 << 20 });
    let checked = 0;
    for (const stones of [14, 16, 18, 20]) {
      for (const { board: b, player } of randomPositions(8, stones, stones)) {
        const position = Position.fromBoard(b, player);
        referee.reset();
        const values = referee.analyze(position, true);
        const best = Math.max(...values.filter((v) => v !== null));
        for (const r of [0, 0.5, 0.99]) {
          const col = pickMove(cloneBoard(b), player, 5, () => r);
          assert.equal(values[col], best, `${stones} stones, random ${r}: column ${col} scores ${values[col]}, best ${best}`);
        }
        checked++;
      }
    }
    assert.equal(checked, 32);
  });
});

describe('search', () => {
  // Player one plays column 4 for an open three on the bottom row: two
  // threats, and player two can block only one.
  const fork = board('.......', '.......', '.......', '.......', '......2', '2.11..2');

  it('levels 3-5 find a win in three plies (a double threat), at any randomness', () => {
    for (const level of [3, 4, 5]) {
      for (const r of [0, 0.5, 0.99]) {
        assert.equal(pickMove(cloneBoard(fork), 1, level, () => r), 4, `level ${level}, random ${r}`);
      }
    }
  });

  it('scores the double threat as a forced win, and the quickest win highest', () => {
    const search = new Search();
    const scores = search.scoreMoves(Position.fromBoard(fork, 1), 4);
    assert.ok(scores[4] > WIN / 2, `column 4 scores ${scores[4]}`);
    for (let col = 0; col < WIDTH; col++) if (col !== 4) assert.ok(scores[col] < scores[4], `column ${col}`);
  });

  it('evaluates mirror-image positions the same', () => {
    for (const { board: b, player } of randomPositions(40, 12, 3)) {
      assert.equal(evaluate(Position.fromBoard(b, player)), evaluate(Position.fromBoard(mirror(b), player)));
    }
  });
});

describe('novice levels', () => {
  // The only win for player one is vertical (column 2), or diagonal (column 4).
  const vertical = board('.......', '.......', '.......', '..1....', '..12...', '2.12.2.');
  const diagonal = board('.......', '.......', '.......', '...11..', '..122..', '.1221.2');

  /** How often `level` takes the win over 400 seeded moves. */
  function winRate(position, winningMove, level, seed) {
    const random = seededRandom(seed);
    let wins = 0;
    for (let i = 0; i < 400; i++) if (pickMove(cloneBoard(position), 1, level, random) === winningMove) wins++;
    return wins / 400;
  }

  it('the positions have exactly the wins described', () => {
    for (const [b, col] of [[vertical, 2], [diagonal, 4]]) {
      for (let c = 0; c < WIDTH; c++) {
        const after = cloneBoard(b);
        makeMove(after, c, 1);
        assert.equal(isWinningState(after, 1), c === col, `column ${c}`);
      }
    }
  });

  it('notice vertical wins more often than diagonal ones, and level 1 more often than level 0', () => {
    const rates = Object.fromEntries(
      [0, 1].flatMap((level) => [
        [`L${level} vertical`, winRate(vertical, 2, level, 1 + level)],
        [`L${level} diagonal`, winRate(diagonal, 4, level, 3 + level)],
      ]),
    );
    assert.ok(rates['L0 vertical'] > rates['L0 diagonal'] + 0.2, JSON.stringify(rates));
    assert.ok(rates['L1 vertical'] > rates['L1 diagonal'] + 0.1, JSON.stringify(rates));
    assert.ok(rates['L1 vertical'] > rates['L0 vertical'], JSON.stringify(rates));
    assert.ok(rates['L1 diagonal'] > rates['L0 diagonal'], JSON.stringify(rates));
    // Level 0 really does miss wins: well under half the diagonal ones.
    assert.ok(rates['L0 diagonal'] < 0.5, JSON.stringify(rates));
  });

  it('only levels 0 and 1 are novices; 2-4 search, deeper at each level; 5 plays perfectly', () => {
    assert.deepEqual(LEVELS.map((l) => l.kind), ['novice', 'novice', 'search', 'search', 'search', 'perfect']);
    const depths = LEVELS.filter((l) => l.kind === 'search').map((l) => l.depth);
    assert.deepEqual([...depths].sort((a, b) => a - b), depths);
  });
});
