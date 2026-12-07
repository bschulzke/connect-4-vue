// The bitboard Position (src/ai/bitboard.ts) must agree with the app's own
// board helpers (src/game/board.ts) on every question the solver asks:
// legal moves, immediate wins, four in a line, and moves that lose at once.
// Checked along 400 seeded random games.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Position, WIDTH } from '../../src/ai/bitboard.ts';
import { cloneBoard, emptyBoard, isValidMove, isWinningState, makeMove } from '../../src/game/board.ts';

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 2 ** 32;
  };
}

const other = (player) => (player === 1 ? 2 : 1);

function winsAfter(board, col, player) {
  const next = cloneBoard(board);
  makeMove(next, col, player);
  return isWinningState(next, player);
}

/** Every position (board, player to move, incremental Position) along random games. */
function* randomPositions(games, seed) {
  const random = seededRandom(seed);
  for (let g = 0; g < games; g++) {
    const board = emptyBoard();
    const position = new Position();
    let toMove = 1;
    for (;;) {
      yield { board, toMove, position };
      const legal = [...Array(WIDTH).keys()].filter((c) => isValidMove(board, c));
      if (legal.length === 0) break;
      const col = legal[Math.floor(random() * legal.length)];
      position.playCol(col);
      makeMove(board, col, toMove);
      if (isWinningState(board, toMove)) {
        assert.ok(position.lastMoverHasFour(), 'bitboard sees the four the board has');
        break;
      }
      assert.ok(!position.lastMoverHasFour(), 'bitboard sees no four when the board has none');
      toMove = other(toMove);
    }
  }
}

function bits(out) {
  return [out[0], out[1]];
}

describe('bitboard Position', () => {
  it('matches the board helpers along 400 random games', () => {
    const seen = new Map();
    const buf = new Int32Array(2);
    let checked = 0;
    for (const { board, toMove, position } of randomPositions(400, 7)) {
      const fromBoard = Position.fromBoard(board, toMove);
      assert.deepEqual(
        [fromBoard.curLo, fromBoard.curHi, fromBoard.maskLo, fromBoard.maskHi, fromBoard.moves],
        [position.curLo, position.curHi, position.maskLo, position.maskHi, position.moves],
        'fromBoard equals the position built move by move',
      );

      const winning = [];
      for (let col = 0; col < WIDTH; col++) {
        assert.equal(position.canPlay(col), isValidMove(board, col), `canPlay(${col})`);
        if (!isValidMove(board, col)) continue;
        const wins = winsAfter(board, col, toMove);
        assert.equal(position.isWinningMove(col), wins, `isWinningMove(${col})`);
        if (wins) winning.push(col);
      }
      assert.equal(position.canWinNext(), winning.length > 0, 'canWinNext');

      // nonLosingMoves (defined when the mover can't win at once): a column is
      // included exactly when playing it leaves the opponent no immediate win.
      if (winning.length === 0) {
        position.nonLosingMoves(buf);
        const included = new Set();
        for (let col = 0; col < WIDTH; col++) {
          const probe = new Position();
          Object.assign(probe, position);
          if (!probe.canPlay(col)) continue;
          const before = [probe.maskLo, probe.maskHi];
          probe.playCol(col);
          const move = [probe.maskLo ^ before[0], probe.maskHi ^ before[1]];
          if ((move[0] & bits(buf)[0]) | (move[1] & bits(buf)[1])) included.add(col);
        }
        for (let col = 0; col < WIDTH; col++) {
          if (!isValidMove(board, col)) continue;
          const after = cloneBoard(board);
          makeMove(after, col, toMove);
          const opponentWins = [...Array(WIDTH).keys()].some(
            (c) => isValidMove(after, c) && winsAfter(after, c, other(toMove)),
          );
          assert.equal(included.has(col), !opponentWins, `nonLosingMoves includes ${col}`);
        }
      }

      // Keys are unique: the same key always means the same position.
      const id = JSON.stringify([board, toMove]);
      const key = position.key();
      assert.ok(Number.isSafeInteger(key));
      if (seen.has(key)) assert.equal(seen.get(key), id, 'key collision');
      else seen.set(key, id);
      checked++;
    }
    assert.ok(checked > 8000, `checked ${checked} positions`);
  });

  it('undo restores the position', () => {
    const p = Position.fromMoves('4453');
    const before = { ...p };
    const lo = p.maskLo;
    const hi = p.maskHi;
    p.playCol(5);
    const move = [p.maskLo ^ lo, p.maskHi ^ hi];
    p.undo(move[0], move[1]);
    assert.deepEqual({ ...p }, before);
  });

  it('fromMoves rejects full columns and sequences that already contain a win', () => {
    assert.throws(() => Position.fromMoves('4444444'));
    assert.throws(() => Position.fromMoves('1212121'));
    assert.throws(() => Position.fromMoves('8'));
  });
});
