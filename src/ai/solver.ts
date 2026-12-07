// A perfect Connect 4 solver, after Pascal Pons's
// (http://blog.gamesolver.org/solving-connect-four/): negamax with alpha-beta
// pruning, null-window iterative narrowing, a transposition table, and moves
// tried in order of how many winning cells they create (centre first on ties).
//
// Scores are from the point of view of the player to move. A position won by
// the player to move scores (stones they have left when they win), so faster
// wins score higher: 22 - (their stones at the win) on a 7x6 board, 0 for a
// draw, negative for a loss.

import { COLUMN_HI, COLUMN_LO, COLUMN_ORDER, HEIGHT, Position, WIDTH } from './bitboard.ts';

const CELLS = WIDTH * HEIGHT;
export const MIN_SCORE = -(CELLS / 2) + 3;
export const MAX_SCORE = (CELLS + 1) / 2 - 3;

/** Integer division rounding toward zero, as in C. */
const div2 = (x: number) => Math.trunc(x / 2);

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/**
 * Transposition table. The slot is key % size and the entry stores the key's
 * low 32 bits; with a prime size above 2^17 the pair identifies a 49-bit key
 * uniquely (Chinese remainder theorem), so no full key is needed.
 */
class TranspositionTable {
  private readonly keys: Uint32Array;
  private readonly values: Uint8Array;
  private readonly size: number;

  constructor(minEntries: number) {
    let size = Math.max(minEntries, (1 << 17) + 1);
    while (!isPrime(size)) size++;
    this.size = size;
    this.keys = new Uint32Array(size);
    this.values = new Uint8Array(size);
  }

  put(key: number, key32: number, value: number): void {
    const i = key % this.size;
    this.keys[i] = key32;
    this.values[i] = value;
  }

  /** The stored value, or 0 if absent. */
  get(key: number, key32: number): number {
    const i = key % this.size;
    return this.keys[i] === key32 ? this.values[i] : 0;
  }

  reset(): void {
    this.keys.fill(0);
    this.values.fill(0);
  }
}

export interface SolverOptions {
  /** Minimum transposition-table entries (rounded up to a prime). Default 2^23. */
  tableEntries?: number;
}

/** Thrown by `solve` when a search passes its node limit. */
export class SearchLimitReached extends Error {
  constructor() {
    super('Search node limit reached');
  }
}

export class Solver {
  /** Positions searched since the last reset. */
  nodes = 0;
  /** `solve` throws SearchLimitReached once `nodes` passes this. */
  nodeLimit = Number.POSITIVE_INFINITY;
  private readonly table: TranspositionTable;
  // One scratch buffer per search depth (at most CELLS plies).
  private readonly bufs = Array.from({ length: CELLS + 1 }, () => new Int32Array(2));
  private readonly moveLo = new Int32Array((CELLS + 1) * WIDTH);
  private readonly moveHi = new Int32Array((CELLS + 1) * WIDTH);
  private readonly moveScore = new Int32Array((CELLS + 1) * WIDTH);

  constructor({ tableEntries = 1 << 23 }: SolverOptions = {}) {
    this.table = new TranspositionTable(tableEntries);
  }

  reset(): void {
    this.nodes = 0;
    this.table.reset();
  }

  private negamax(p: Position, alpha: number, beta: number): number {
    if (++this.nodes > this.nodeLimit) throw new SearchLimitReached();
    const ply = p.moves;
    const buf = this.bufs[ply];
    p.nonLosingMoves(buf);
    const nextLo = buf[0];
    const nextHi = buf[1];
    if ((nextLo | nextHi) === 0) return -div2(CELLS - p.moves);
    if (p.moves >= CELLS - 2) return 0;

    let min = -div2(CELLS - 2 - p.moves);
    if (alpha < min) {
      alpha = min;
      if (alpha >= beta) return alpha;
    }
    let max = div2(CELLS - 1 - p.moves);
    const key = p.key();
    const key32 = p.key32();
    const stored = this.table.get(key, key32);
    if (stored) {
      if (stored > MAX_SCORE - MIN_SCORE + 1) {
        // lower bound
        min = stored + 2 * MIN_SCORE - MAX_SCORE - 2;
        if (alpha < min) {
          alpha = min;
          if (alpha >= beta) return alpha;
        }
      } else {
        // upper bound
        max = stored + MIN_SCORE - 1;
      }
    }
    if (beta > max) {
      beta = max;
      if (alpha >= beta) return beta;
    }

    // Order moves: most winning cells first; on ties, nearer the centre.
    // Insertion sort, adding columns from the edge inwards so that among
    // equal scores the later (more central) column comes out first.
    const base = ply * WIDTH;
    let n = 0;
    for (let i = WIDTH - 1; i >= 0; i--) {
      const col = COLUMN_ORDER[i];
      const mLo = nextLo & COLUMN_LO[col];
      const mHi = nextHi & COLUMN_HI[col];
      if ((mLo | mHi) === 0) continue;
      const score = p.moveScore(mLo, mHi);
      let j = n++;
      for (; j > 0 && this.moveScore[base + j - 1] > score; j--) {
        this.moveScore[base + j] = this.moveScore[base + j - 1];
        this.moveLo[base + j] = this.moveLo[base + j - 1];
        this.moveHi[base + j] = this.moveHi[base + j - 1];
      }
      this.moveScore[base + j] = score;
      this.moveLo[base + j] = mLo;
      this.moveHi[base + j] = mHi;
    }

    for (let k = n - 1; k >= 0; k--) {
      const mLo = this.moveLo[base + k];
      const mHi = this.moveHi[base + k];
      p.play(mLo, mHi);
      const score = -this.negamax(p, -beta, -alpha);
      p.undo(mLo, mHi);
      if (score >= beta) {
        this.table.put(key, key32, score + MAX_SCORE - 2 * MIN_SCORE + 2);
        return score;
      }
      if (score > alpha) alpha = score;
    }
    this.table.put(key, key32, alpha - MIN_SCORE + 1);
    return alpha;
  }

  /**
   * The exact score of a position for the player to move (see the top of
   * this file). With `weak`, only its sign: 1 win, 0 draw, -1 loss.
   * The position must not already contain four in a line.
   */
  solve(position: Position, weak = false): number {
    const p = position.clone();
    if (p.canWinNext()) return weak ? 1 : div2(CELLS + 1 - p.moves);
    let min = -div2(CELLS - p.moves);
    let max = div2(CELLS + 1 - p.moves);
    if (weak) {
      min = -1;
      max = 1;
    }
    while (min < max) {
      let med = min + div2(max - min);
      if (med <= 0 && div2(min) < med) med = div2(min);
      else if (med >= 0 && div2(max) > med) med = div2(max);
      const r = this.negamax(p, med, med + 1);
      if (r <= med) max = r;
      else min = r;
    }
    // `+ 0` turns -0 into 0.
    return (weak ? Math.sign(min) : min) + 0;
  }

  /**
   * The score of playing each column (null where the column is full), from
   * the point of view of the player to move.
   */
  analyze(position: Position, weak = false): (number | null)[] {
    const scores: (number | null)[] = [];
    for (let col = 0; col < WIDTH; col++) {
      if (!position.canPlay(col)) {
        scores.push(null);
      } else if (position.isWinningMove(col)) {
        scores.push(weak ? 1 : div2(CELLS + 1 - position.moves));
      } else {
        const next = position.clone();
        next.playCol(col);
        scores.push(0 - this.solve(next, weak));
      }
    }
    return scores;
  }
}
