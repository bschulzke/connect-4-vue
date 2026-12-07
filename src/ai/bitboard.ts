// A fast Connect 4 position for search, after Pascal Pons's bitboard design
// (http://blog.gamesolver.org/solving-connect-four/06-bitboard/).
//
// Each column takes 7 bits: 6 cells from the bottom up plus an empty sentinel
// bit on top, so column c's bottom cell is bit 7c. The board is 49 bits, more
// than JavaScript's 32-bit bitwise operators handle, so it is split in two:
// `lo` holds columns 0-3 (bits 0-27) and `hi` columns 4-6 (bits 28-48, stored
// from bit 0). A column never straddles the two words, so a carry from adding
// a column's bottom bit stays inside its word; only shifts cross between them.
//
// Two masks describe the position: `mask` has a bit for every stone and
// `cur` a bit for each stone of the player to move.

import type { Board, Cell } from '../game/board.ts';

export const WIDTH = 7;
export const HEIGHT = 6;
const H1 = HEIGHT + 1;
const LO_COLS = 4;
const LO_BITS = LO_COLS * H1; // 28
const LO_MASK = (1 << LO_BITS) - 1; // 0x0fffffff
const HI_MASK = (1 << ((WIDTH - LO_COLS) * H1)) - 1; // 21 bits

const COLUMN = (1 << HEIGHT) - 1; // 0b111111

/** Bit offset of a column inside its word. */
function offset(col: number): number {
  return (col < LO_COLS ? col : col - LO_COLS) * H1;
}

function spread(bits: number, cols: number): number {
  let mask = 0;
  for (let c = 0; c < cols; c++) mask |= bits << (c * H1);
  return mask;
}

const BOTTOM_LO = spread(1, LO_COLS);
const BOTTOM_HI = spread(1, WIDTH - LO_COLS);
const BOARD_LO = spread(COLUMN, LO_COLS);
const BOARD_HI = spread(COLUMN, WIDTH - LO_COLS);

/** Search order: centre first, then outwards. */
export const COLUMN_ORDER: readonly number[] = [3, 2, 4, 1, 5, 0, 6];

// Shifts of the 49-bit value (lo, hi) by k bits (1 <= k <= 28).
const shlLo = (lo: number, k: number) => (lo << k) & LO_MASK;
const shlHi = (lo: number, hi: number, k: number) => ((hi << k) | (lo >>> (LO_BITS - k))) & HI_MASK;
const shrLo = (lo: number, hi: number, k: number) => ((lo >>> k) | (hi << (LO_BITS - k))) & LO_MASK;
const shrHi = (hi: number, k: number) => hi >>> k;

export function popcount(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return Math.imul(x, 0x01010101) >>> 24;
}

/**
 * Where `pos`'s player would complete four, among the empty cells of `mask`
 * (whether or not those cells can be played yet). Written to `out` as [lo, hi].
 */
function winningCells(posLo: number, posHi: number, maskLo: number, maskHi: number, out: Int32Array): void {
  // vertical: three below
  let rLo = shlLo(posLo, 1) & shlLo(posLo, 2) & shlLo(posLo, 3);
  let rHi = shlHi(posLo, posHi, 1) & shlHi(posLo, posHi, 2) & shlHi(posLo, posHi, 3);

  // horizontal (step H1) and the two diagonals (steps HEIGHT and HEIGHT + 2)
  for (let i = 0; i < 3; i++) {
    const s = i === 0 ? H1 : i === 1 ? HEIGHT : HEIGHT + 2;
    // two on the left: ___X X? or X_XX
    let pLo = shlLo(posLo, s) & shlLo(posLo, 2 * s);
    let pHi = shlHi(posLo, posHi, s) & shlHi(posLo, posHi, 2 * s);
    rLo |= pLo & shlLo(posLo, 3 * s);
    rHi |= pHi & shlHi(posLo, posHi, 3 * s);
    rLo |= pLo & shrLo(posLo, posHi, s);
    rHi |= pHi & shrHi(posHi, s);
    // two on the right
    pLo = shrLo(posLo, posHi, s) & shrLo(posLo, posHi, 2 * s);
    pHi = shrHi(posHi, s) & shrHi(posHi, 2 * s);
    rLo |= pLo & shlLo(posLo, s);
    rHi |= pHi & shlHi(posLo, posHi, s);
    rLo |= pLo & shrLo(posLo, posHi, 3 * s);
    rHi |= pHi & shrHi(posHi, 3 * s);
  }

  out[0] = rLo & (BOARD_LO ^ maskLo);
  out[1] = rHi & (BOARD_HI ^ maskHi);
}

/** Whether `pos` contains four in a line. */
function hasFour(lo: number, hi: number): boolean {
  for (const s of [1, H1, HEIGHT, HEIGHT + 2]) {
    const mLo = lo & shrLo(lo, hi, s);
    const mHi = hi & shrHi(hi, s);
    if ((mLo & shrLo(mLo, mHi, 2 * s)) | (mHi & shrHi(mHi, 2 * s))) return true;
  }
  return false;
}

const scratch = new Int32Array(2);

export class Position {
  curLo = 0;
  curHi = 0;
  maskLo = 0;
  maskHi = 0;
  /** Stones played so far. */
  moves = 0;

  clone(): Position {
    const p = new Position();
    p.curLo = this.curLo;
    p.curHi = this.curHi;
    p.maskLo = this.maskLo;
    p.maskHi = this.maskHi;
    p.moves = this.moves;
    return p;
  }

  /**
   * A position from the app's board (column-major, row 0 at the top) with
   * `toMove` to play next.
   */
  static fromBoard(board: Board, toMove: Cell): Position {
    const p = new Position();
    for (let col = 0; col < WIDTH; col++) {
      for (let row = 0; row < HEIGHT; row++) {
        const cell = board[col][row];
        if (cell === 0) continue;
        const bit = 1 << (offset(col) + (HEIGHT - 1 - row));
        if (col < LO_COLS) {
          p.maskLo |= bit;
          if (cell === toMove) p.curLo |= bit;
        } else {
          p.maskHi |= bit;
          if (cell === toMove) p.curHi |= bit;
        }
        p.moves++;
      }
    }
    return p;
  }

  /**
   * A position from a sequence of 1-based column digits, the format of
   * Pascal Pons's test sets ("4453" = columns 3, 3, 4, 2). Throws if a move is
   * illegal or would complete four.
   */
  static fromMoves(sequence: string): Position {
    const p = new Position();
    for (const ch of sequence) {
      const col = Number(ch) - 1;
      if (!(col >= 0 && col < WIDTH) || !p.canPlay(col) || p.isWinningMove(col)) {
        throw new Error(`Invalid move sequence at "${ch}" in ${sequence}`);
      }
      p.playCol(col);
    }
    return p;
  }

  canPlay(col: number): boolean {
    const top = 1 << (offset(col) + HEIGHT - 1);
    return ((col < LO_COLS ? this.maskLo : this.maskHi) & top) === 0;
  }

  /** Plays in a column that has room. */
  playCol(col: number): void {
    const bottom = 1 << offset(col);
    if (col < LO_COLS) {
      const lo = (this.maskLo + bottom) & (COLUMN << offset(col)) & ~this.maskLo;
      this.play(lo, 0);
    } else {
      const hi = (this.maskHi + bottom) & (COLUMN << offset(col)) & ~this.maskHi;
      this.play(0, hi);
    }
  }

  /** Plays a single-bit move (one of the bits from `possible`). */
  play(moveLo: number, moveHi: number): void {
    this.curLo ^= this.maskLo;
    this.curHi ^= this.maskHi;
    this.maskLo |= moveLo;
    this.maskHi |= moveHi;
    this.moves++;
  }

  /** Takes back `play(moveLo, moveHi)`. */
  undo(moveLo: number, moveHi: number): void {
    this.maskLo ^= moveLo;
    this.maskHi ^= moveHi;
    this.curLo ^= this.maskLo;
    this.curHi ^= this.maskHi;
    this.moves--;
  }

  /** Whether playing this column wins at once for the player to move. */
  isWinningMove(col: number): boolean {
    this.winning(scratch);
    const lo = (this.maskLo + BOTTOM_LO) & BOARD_LO;
    const hi = (this.maskHi + BOTTOM_HI) & BOARD_HI;
    const column = COLUMN << offset(col);
    return col < LO_COLS ? (scratch[0] & lo & column) !== 0 : (scratch[1] & hi & column) !== 0;
  }

  /** Whether the player to move can win with their next stone. */
  canWinNext(): boolean {
    this.winning(scratch);
    return (
      (scratch[0] & (this.maskLo + BOTTOM_LO) & BOARD_LO) !== 0 ||
      (scratch[1] & (this.maskHi + BOTTOM_HI) & BOARD_HI) !== 0
    );
  }

  /** Cells the player to move would win by filling, into `out`. */
  winning(out: Int32Array): void {
    winningCells(this.curLo, this.curHi, this.maskLo, this.maskHi, out);
  }

  /** Cells the opponent would win by filling, into `out`. */
  opponentWinning(out: Int32Array): void {
    winningCells(this.curLo ^ this.maskLo, this.curHi ^ this.maskHi, this.maskLo, this.maskHi, out);
  }

  /**
   * Moves that don't lose at once, as bits into `out`: when the opponent
   * threatens to win, only the block (or nothing, if there are two threats),
   * and never directly below a cell where the opponent would win. Assumes the
   * player to move cannot win immediately.
   */
  nonLosingMoves(out: Int32Array): void {
    let possLo = (this.maskLo + BOTTOM_LO) & BOARD_LO;
    let possHi = (this.maskHi + BOTTOM_HI) & BOARD_HI;
    this.opponentWinning(out);
    const oppLo = out[0];
    const oppHi = out[1];
    const forcedLo = possLo & oppLo;
    const forcedHi = possHi & oppHi;
    if (forcedLo | forcedHi) {
      if (popcount(forcedLo) + popcount(forcedHi) > 1) {
        out[0] = 0;
        out[1] = 0;
        return;
      }
      possLo = forcedLo;
      possHi = forcedHi;
    }
    out[0] = possLo & ~shrLo(oppLo, oppHi, 1);
    out[1] = possHi & ~shrHi(oppHi, 1);
  }

  /** How many winning cells the player who just moved has after `move`. */
  moveScore(moveLo: number, moveHi: number): number {
    winningCells(this.curLo | moveLo, this.curHi | moveHi, this.maskLo | moveLo, this.maskHi | moveHi, scratch);
    return popcount(scratch[0]) + popcount(scratch[1]);
  }

  /** Whether the player who just moved has four in a line. */
  lastMoverHasFour(): boolean {
    return hasFour(this.curLo ^ this.maskLo, this.curHi ^ this.maskHi);
  }

  /** A unique 49-bit key: cur + mask. Exact as a double. */
  key(): number {
    return (this.curHi + this.maskHi) * 2 ** LO_BITS + (this.curLo + this.maskLo);
  }

  /** The low 32 bits of `key()`. */
  key32(): number {
    return ((this.curLo + this.maskLo) | ((this.curHi + this.maskHi) << LO_BITS)) >>> 0;
  }
}

/** Each column's cells in the low and high words (one of the two is 0). */
export const COLUMN_LO: readonly number[] = Array.from({ length: WIDTH }, (_, c) => (c < LO_COLS ? COLUMN << offset(c) : 0));
export const COLUMN_HI: readonly number[] = Array.from({ length: WIDTH }, (_, c) => (c < LO_COLS ? 0 : COLUMN << offset(c)));

/** The bit for a cell (row 0 = bottom) as [lo, hi]. */
export function cellMask(col: number, row: number): [number, number] {
  const bit = 1 << (offset(col) + row);
  return col < LO_COLS ? [bit, 0] : [0, bit];
}

/** Winning cells for the stones `pos` among the empty cells of `mask`, as [lo, hi]. */
export function winningCellsOf(posLo: number, posHi: number, maskLo: number, maskHi: number, out: Int32Array): void {
  winningCells(posLo, posHi, maskLo, maskHi, out);
}
