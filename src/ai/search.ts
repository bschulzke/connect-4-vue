// Depth-limited alpha-beta search with a heuristic evaluation, on the
// bitboard Position. Used by difficulty levels 2-5 (see levels.ts); level 5
// also uses the perfect solver once positions are small enough.
//
// Scores are from the point of view of the player to move. A forced win
// scores WIN minus the number of stones on the board before the winning
// move, so sooner wins score higher; a forced loss is the negative. Anything
// else is the heuristic evaluation, far smaller than WIN.

import { COLUMN_ORDER, HEIGHT, Position, WIDTH, cellMask, popcount, winningCellsOf } from './bitboard.ts';

export const WIN = 100000;

// ------------------------------------------------------------ evaluation ---

/** Every line of four cells on the board, as [lo, hi] masks. */
const WINDOWS: [number, number][] = [];
{
  const add = (cells: [number, number][]) => {
    let lo = 0;
    let hi = 0;
    for (const [c, r] of cells) {
      const [l, h] = cellMask(c, r);
      lo |= l;
      hi |= h;
    }
    WINDOWS.push([lo, hi]);
  };
  for (let c = 0; c < WIDTH; c++) {
    for (let r = 0; r < HEIGHT; r++) {
      if (c + 3 < WIDTH) add([0, 1, 2, 3].map((i) => [c + i, r]));
      if (r + 3 < HEIGHT) add([0, 1, 2, 3].map((i) => [c, r + i]));
      if (c + 3 < WIDTH && r + 3 < HEIGHT) add([0, 1, 2, 3].map((i) => [c + i, r + i]));
      if (c + 3 < WIDTH && r - 3 >= 0) add([0, 1, 2, 3].map((i) => [c + i, r - i]));
    }
  }
}
const WINDOW_LO = Int32Array.from(WINDOWS, (w) => w[0]);
const WINDOW_HI = Int32Array.from(WINDOWS, (w) => w[1]);

/** Cells on odd rows counting from 1 at the bottom (rows 0, 2, 4 here), and on even rows. */
function rowsMask(parity: number): [number, number] {
  let lo = 0;
  let hi = 0;
  for (let c = 0; c < WIDTH; c++) {
    for (let r = parity; r < HEIGHT; r += 2) {
      const [l, h] = cellMask(c, r);
      lo |= l;
      hi |= h;
    }
  }
  return [lo, hi];
}
const [ODD_LO, ODD_HI] = rowsMask(0);
const [EVEN_LO, EVEN_HI] = rowsMask(1);
const [CENTRE_LO, CENTRE_HI] = (() => {
  let lo = 0;
  let hi = 0;
  for (let r = 0; r < HEIGHT; r++) {
    const [l, h] = cellMask(3, r);
    lo |= l;
    hi |= h;
  }
  return [lo, hi];
})();

/** Weight of an open window by how many of its four cells one player holds. */
const WINDOW_WEIGHT = [0, 1, 4, 16, 0];
const CENTRE_WEIGHT = 3;
const THREAT_WEIGHT = 6;
/**
 * Extra for a threat on a row that suits its owner: odd rows (counting from
 * 1 at the bottom) for the player who moved first, even rows for the other.
 * Late in the game the cells fill in turn, so these are the threats that
 * tend to come good (zugzwang).
 */
const PARITY_WEIGHT = 10;

const scratch = new Int32Array(2);

function threatScore(posLo: number, posHi: number, p: Position, first: boolean): number {
  winningCellsOf(posLo, posHi, p.maskLo, p.maskHi, scratch);
  const lo = scratch[0];
  const hi = scratch[1];
  const all = popcount(lo) + popcount(hi);
  const good = first ? popcount(lo & ODD_LO) + popcount(hi & ODD_HI) : popcount(lo & EVEN_LO) + popcount(hi & EVEN_HI);
  return THREAT_WEIGHT * all + PARITY_WEIGHT * good;
}

/**
 * Heuristic value of a position for the player to move (no four on the
 * board): open windows, centre stones, and threats (empty cells that would
 * complete four), with a bonus for threats on the owner's good rows.
 */
export function evaluate(p: Position): number {
  const meLo = p.curLo;
  const meHi = p.curHi;
  const opLo = p.curLo ^ p.maskLo;
  const opHi = p.curHi ^ p.maskHi;
  let score = 0;
  for (let i = 0; i < WINDOW_LO.length; i++) {
    const wLo = WINDOW_LO[i];
    const wHi = WINDOW_HI[i];
    const mine = popcount(meLo & wLo) + popcount(meHi & wHi);
    const theirs = popcount(opLo & wLo) + popcount(opHi & wHi);
    if (theirs === 0) score += WINDOW_WEIGHT[mine];
    else if (mine === 0) score -= WINDOW_WEIGHT[theirs];
  }
  score +=
    CENTRE_WEIGHT *
    (popcount(meLo & CENTRE_LO) + popcount(meHi & CENTRE_HI) - popcount(opLo & CENTRE_LO) - popcount(opHi & CENTRE_HI));
  const meFirst = p.moves % 2 === 0;
  score += threatScore(meLo, meHi, p, meFirst) - threatScore(opLo, opHi, p, !meFirst);
  return score;
}

// ---------------------------------------------------------------- search ---

/** Thrown when a search passes its node limit. */
export class NodeLimitReached extends Error {
  constructor() {
    super('Node limit reached');
  }
}

const EXACT = 1;
const LOWER = 2;
const UPPER = 3;
const BOTTOM_LO = [0, 1, 2, 3].reduce((m, c) => m | cellMask(c, 0)[0], 0);
const BOTTOM_HI = [4, 5, 6].reduce((m, c) => m | cellMask(c, 0)[1], 0);
const BOARD_LO = (() => {
  let m = 0;
  for (let c = 0; c < 4; c++) for (let r = 0; r < HEIGHT; r++) m |= cellMask(c, r)[0];
  return m;
})();
const BOARD_HI = (() => {
  let m = 0;
  for (let c = 4; c < WIDTH; c++) for (let r = 0; r < HEIGHT; r++) m |= cellMask(c, r)[1];
  return m;
})();
const COL_LO = Array.from({ length: WIDTH }, (_, c) => (c < 4 ? BOARD_LO & (0x3f << (7 * c)) : 0));
const COL_HI = Array.from({ length: WIDTH }, (_, c) => (c < 4 ? 0 : BOARD_HI & (0x3f << (7 * (c - 4)))));

export class Search {
  nodes = 0;
  nodeLimit = Number.POSITIVE_INFINITY;
  private readonly size: number;
  private readonly keys: Float64Array;
  private readonly depths: Int8Array;
  private readonly values: Int32Array;
  private readonly flags: Int8Array;
  private readonly best: Int8Array;

  constructor(tableEntries = 1 << 18) {
    this.size = tableEntries;
    this.keys = new Float64Array(tableEntries);
    this.depths = new Int8Array(tableEntries);
    this.values = new Int32Array(tableEntries);
    this.flags = new Int8Array(tableEntries);
    this.best = new Int8Array(tableEntries);
  }

  reset(): void {
    this.nodes = 0;
    this.keys.fill(0);
    this.flags.fill(0);
  }

  private negamax(p: Position, depth: number, alpha: number, beta: number): number {
    if (++this.nodes > this.nodeLimit) throw new NodeLimitReached();
    if (p.canWinNext()) return WIN - p.moves;
    if (p.moves === WIDTH * HEIGHT) return 0;
    // Every move lets the opponent win at once (two threats, or a threat
    // with the only block under another): lost, whatever the depth left.
    p.nonLosingMoves(scratch);
    if ((scratch[0] | scratch[1]) === 0) return -(WIN - p.moves - 1);
    if (depth === 0) return evaluate(p);

    const key = p.key();
    const slot = key % this.size;
    let ttMove = -1;
    if (this.keys[slot] === key && this.flags[slot] !== 0) {
      ttMove = this.best[slot];
      if (this.depths[slot] >= depth) {
        const v = this.values[slot];
        const f = this.flags[slot];
        if (f === EXACT) return v;
        if (f === LOWER && v >= beta) return v;
        if (f === UPPER && v <= alpha) return v;
      }
    }

    const possLo = (p.maskLo + BOTTOM_LO) & BOARD_LO;
    const possHi = (p.maskHi + BOTTOM_HI) & BOARD_HI;
    const alpha0 = alpha;
    let bestValue = Number.NEGATIVE_INFINITY;
    let bestCol = -1;
    for (let i = -1; i < WIDTH; i++) {
      const col = i < 0 ? ttMove : COLUMN_ORDER[i];
      if (col < 0 || (i >= 0 && col === ttMove)) continue;
      const mLo = possLo & COL_LO[col];
      const mHi = possHi & COL_HI[col];
      if ((mLo | mHi) === 0) continue;
      p.play(mLo, mHi);
      const v = -this.negamax(p, depth - 1, -beta, -alpha);
      p.undo(mLo, mHi);
      if (v > bestValue) {
        bestValue = v;
        bestCol = col;
      }
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    if (bestCol < 0) return 0; // board full

    this.keys[slot] = key;
    this.depths[slot] = depth;
    this.values[slot] = bestValue;
    this.best[slot] = bestCol;
    this.flags[slot] = bestValue <= alpha0 ? UPPER : bestValue >= beta ? LOWER : EXACT;
    return bestValue;
  }

  /**
   * The value of each column for the player to move, searching `depth` plies
   * in all (the move itself counts as one); null where the column is full.
   * Throws NodeLimitReached past `nodeLimit`.
   */
  scoreMoves(position: Position, depth: number): (number | null)[] {
    const p = position.clone();
    const scores: (number | null)[] = Array(WIDTH).fill(null);
    for (const col of COLUMN_ORDER) {
      if (!p.canPlay(col)) continue;
      if (p.isWinningMove(col)) {
        scores[col] = WIN - p.moves;
        continue;
      }
      const before = [p.maskLo, p.maskHi];
      p.playCol(col);
      const mLo = p.maskLo ^ before[0];
      const mHi = p.maskHi ^ before[1];
      scores[col] = 0 - this.negamax(p, depth - 1, -2 * WIN, 2 * WIN);
      p.undo(mLo, mHi);
    }
    return scores;
  }
}
