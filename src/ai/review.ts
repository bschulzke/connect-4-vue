// Game review: after a game, find the move that decided it for one player
// (the "pivot"), what would have been better, and how the opponent wins from
// there.
//
// Each of the reviewed player's moves gets one of two checks:
//
//   solver       From about the middle of the game the perfect solver settles
//                the position within a node budget. It gives every column's
//                value with perfect play (win, draw or loss), so a mistake is
//                exact: a move worth less than the best one. "Better" columns
//                keep the best value.
//   short-range  Earlier, a search a fixed number of plies deep looks for a
//                forced win by the opponent. Finding one is a proof: this
//                move loses within that many moves however you play. It is a
//                mistake if another column had no such quick loss. "Better"
//                columns avoid the quick loss; that says nothing about how
//                good they are in the long run.
//
// The pivot is the last move that threw away a result the player had: in a
// lost game, the last mistake of either kind; in a drawn game, the last move
// that turned a win into a draw (a loss given back doesn't matter in
// hindsight); in a won game, none.
//
// Moves are reviewed from the last to the first, so the solver's table is
// warm for earlier positions, and once the solver fails for one position it
// isn't tried again for earlier (harder) ones. Every search is limited by
// node counts, so a review depends only on the moves.

import type { Cell } from '../game/board.ts';
import { COLUMN_ORDER, HEIGHT, Position, WIDTH } from './bitboard.ts';
import { Search, WIN } from './search.ts';
import { SearchLimitReached, Solver } from './solver.ts';

export type Value = -1 | 0 | 1;

export interface MoveCheck {
  /** Index of the move in the game (0 = the first move of the game). */
  ply: number;
  /** The column played. */
  column: number;
  /** Which check judged the move; 'none' if neither could (it's not a mistake). */
  check: 'solver' | 'short-range' | 'none';
  /** Solver: the best value available, and the value of the move played. */
  before?: Value;
  after?: Value;
  /**
   * Short-range: how many moves the opponent needs to win after this move,
   * counting the winning one, or null if no quick win was found.
   */
  lossIn?: number | null;
  /**
   * Columns that would have done better. Short-range mistakes: every column
   * with no quick loss. Solver mistakes: only filled in for the pivot (see
   * GameReview.betterComplete); empty otherwise.
   */
  better: number[];
  mistake: boolean;
}

export interface GameReview {
  /** The reviewed player. */
  player: Cell;
  outcome: 'won' | 'drew' | 'lost' | 'unfinished';
  /** The reviewed player's moves, in game order. */
  moves: MoveCheck[];
  /** The move that decided the game against the player, or null. */
  pivot: MoveCheck | null;
  /**
   * After the pivot move, how the opponent wins: columns in order,
   * opponent first, alternating. Empty when the pivot leads to a draw.
   */
  line: number[];
  /** Whether `line` reaches the opponent's winning move (it may be cut short). */
  lineEndsInWin: boolean;
  /**
   * For a solver pivot, whether every column was settled when finding the
   * better ones; if not, `pivot.better` lists the ones found, and there may be
   * more.
   */
  betterComplete: boolean;
  /**
   * The first of the player's moves the solver graded (a ply), or null. Moves
   * before it were checked only for quick losses.
   */
  solverFrom: number | null;
  /** Whether some of the player's moves couldn't be checked by either check. */
  someUnchecked: boolean;
}

export interface ReviewOptions {
  /** Solver nodes per position. */
  solverNodes?: number;
  /** Plies the short-range check searches, counting the move itself. */
  shortRangeDepth?: number;
  /** Search nodes per position for the short-range check. */
  shortRangeNodes?: number;
  /** Longest forced line to show. */
  maxLine?: number;
  /** Solver or search nodes for each move of the forced line. */
  lineNodes?: number;
}

const DEFAULTS: Required<ReviewOptions> = {
  solverNodes: 2_000_000,
  shortRangeDepth: 10,
  shortRangeNodes: 2_000_000,
  maxLine: 10,
  lineNodes: 300_000,
};

const CELLS = WIDTH * HEIGHT;

/** Plays `moves` from the empty board; throws on an illegal move or a move after a win. */
function positionsOf(moves: number[]): { positions: Position[]; winner: Cell; full: boolean } {
  const positions: Position[] = [];
  const p = new Position();
  let winner: Cell = 0;
  for (let i = 0; i < moves.length; i++) {
    const col = moves[i];
    if (winner || !Number.isInteger(col) || col < 0 || col >= WIDTH || !p.canPlay(col)) {
      throw new Error(`Move ${i} (column ${col}) is not legal`);
    }
    positions.push(p.clone());
    const wins = p.isWinningMove(col);
    p.playCol(col);
    if (wins) winner = (i % 2 === 0 ? 1 : 2) as Cell;
  }
  return { positions, winner, full: p.moves === CELLS };
}

/** The solver's value of a position for the player to move, or null past the node budget. */
function solverValue(solver: Solver, position: Position, nodes: number): Value | null {
  if (position.canWinNext()) return 1;
  solver.nodes = 0;
  solver.nodeLimit = nodes;
  try {
    return solver.solve(position, true) as Value;
  } catch (e) {
    if (e instanceof SearchLimitReached) return null;
    throw e;
  }
}

/** Opponent moves to a forced win after the mover's move, from a search score; null if none. */
function lossInFromScore(score: number | null, stonesAfter: number): number | null {
  if (score === null || score > -WIN / 2) return null;
  // score = -(WIN - k), k = stones on the board before the opponent's winning move.
  const k = WIN + score;
  return (k - stonesAfter) / 2 + 1;
}

/** Search scores of every column, or null past the node budget. */
function searchScores(search: Search, position: Position, depth: number, nodes: number): (number | null)[] | null {
  search.reset();
  search.nodeLimit = nodes;
  try {
    return search.scoreMoves(position, depth);
  } catch {
    return null;
  }
}

/**
 * Columns from `position` worth `target` for the player to move, solving each
 * reply on its own budget. Replies the solver can't settle are left out, so
 * the list may be incomplete; `complete` says whether every column was settled.
 */
function columnsWorth(solver: Solver, position: Position, target: Value, nodes: number) {
  const found: number[] = [];
  let complete = true;
  for (const col of COLUMN_ORDER) {
    if (!position.canPlay(col)) continue;
    let value: Value | null;
    if (position.isWinningMove(col)) value = 1;
    else {
      const next = position.clone();
      next.playCol(col);
      const v = next.moves === CELLS ? 0 : solverValue(solver, next, nodes);
      value = v === null ? null : ((0 - v) as Value);
    }
    if (value === null) complete = false;
    else if (value === target) found.push(col);
  }
  return { found, complete };
}

function shortRangeCheck(
  ply: number,
  column: number,
  position: Position,
  search: Search,
  opts: Required<ReviewOptions>,
): MoveCheck {
  const scores = searchScores(search, position, opts.shortRangeDepth, opts.shortRangeNodes);
  if (!scores) return { ply, column, check: 'none', mistake: false, better: [] };
  const stonesAfter = position.moves + 1;
  const lossIn = lossInFromScore(scores[column], stonesAfter);
  const safe = COLUMN_ORDER.filter((c) => scores[c] !== null && lossInFromScore(scores[c], stonesAfter) === null);
  const mistake = lossIn !== null && safe.length > 0;
  return { ply, column, check: 'short-range', lossIn, mistake, better: mistake ? safe : [] };
}

/**
 * The forced continuation from `position` (opponent of the reviewed player to
 * move): each side plays its best move, by exact solver scores where the
 * solver settles the position, else by search. Stops at a win, a full board or
 * `maxLine` moves.
 */
function forcedLine(position: Position, solver: Solver, search: Search, opts: Required<ReviewOptions>) {
  const p = position.clone();
  const line: number[] = [];
  while (line.length < opts.maxLine && p.moves < CELLS) {
    const win = COLUMN_ORDER.find((c) => p.canPlay(c) && p.isWinningMove(c));
    if (win !== undefined) {
      line.push(win);
      return { line, endsInWin: true };
    }
    let scores: (number | null)[] | null = null;
    solver.nodes = 0;
    solver.nodeLimit = opts.lineNodes;
    try {
      scores = solver.analyze(p);
    } catch (e) {
      if (!(e instanceof SearchLimitReached)) throw e;
      // Search instead, as deep as the budget allows.
      for (const depth of [opts.shortRangeDepth, 6, 4, 2]) {
        scores = searchScores(search, p, depth, opts.lineNodes);
        if (scores) break;
      }
    }
    if (!scores) break;
    const legal = COLUMN_ORDER.filter((c) => scores[c] !== null);
    if (!legal.length) break;
    const top = Math.max(...legal.map((c) => scores[c] as number));
    const tied = legal.filter((c) => scores[c] === top);
    // Among equally good moves, block a win the other side threatens next, as
    // a person would, so the line shows the threat that can't be covered.
    const blocks = tied.filter((c) => {
      const q = p.clone();
      q.curLo ^= q.maskLo;
      q.curHi ^= q.maskHi;
      return q.isWinningMove(c);
    });
    const best = blocks[0] ?? tied[0];
    line.push(best);
    p.playCol(best);
  }
  return { line, endsInWin: false };
}

/** Reviews `player`'s moves in a game given as the columns played, Player One first. */
export function reviewGame(moves: number[], player: Cell, options: ReviewOptions = {}): GameReview {
  const opts = { ...DEFAULTS, ...options };
  const { positions, winner, full } = positionsOf(moves);
  const outcome: GameReview['outcome'] =
    winner === player ? 'won' : winner ? 'lost' : full ? 'drew' : 'unfinished';

  const solver = new Solver({ tableEntries: 1 << 20 });
  const search = new Search();

  // The solver's value of every position, for the player to move, from the
  // end back to the first one it can't settle (earlier ones are harder).
  // values[k] is the position before move k; values[moves.length] the final one.
  const values: (Value | null)[] = Array(moves.length + 1).fill(null);
  const final = positions.at(-1)?.clone();
  if (final && moves.length) {
    final.playCol(moves.at(-1)!);
    values[moves.length] = winner ? -1 : full ? 0 : solverValue(solver, final, opts.solverNodes);
  }
  for (let k = moves.length - 1; k >= 0 && values[k + 1] !== null; k--) {
    values[k] = solverValue(solver, positions[k], opts.solverNodes);
  }

  const checks: MoveCheck[] = [];
  for (let ply = 0; ply < moves.length; ply++) {
    if ((ply % 2 === 0 ? 1 : 2) !== player) continue;
    const column = moves[ply];
    const before = values[ply];
    const next = values[ply + 1];
    if (before === null || next === null) {
      checks.push(shortRangeCheck(ply, column, positions[ply], search, opts));
      continue;
    }
    // The value after the move, for the player who made it.
    const after = (0 - next) as Value;
    const mistake = after < before;
    checks.push({
      ply,
      column,
      check: 'solver',
      before,
      after,
      mistake,
      // Filled in below for the pivot only: finding them costs a solve per column.
      better: [],
    });
  }

  const decisive = checks.filter((m) => {
    if (!m.mistake) return false;
    if (outcome === 'lost' || outcome === 'unfinished') return true;
    if (outcome === 'drew') return m.check === 'solver' && m.before === 1;
    return false;
  });
  const pivot = outcome === 'won' ? null : (decisive.at(-1) ?? null);
  let betterComplete = true;
  if (pivot?.check === 'solver') {
    const worth = columnsWorth(solver, positions[pivot.ply], pivot.before!, opts.solverNodes);
    pivot.better = worth.found;
    betterComplete = worth.complete;
  }
  const solverFrom = checks.find((m) => m.check === 'solver')?.ply ?? null;

  let line: number[] = [];
  let lineEndsInWin = false;
  const leadsToLoss = pivot && (pivot.check === 'short-range' || pivot.after === -1);
  if (pivot && leadsToLoss) {
    const after = positions[pivot.ply].clone();
    after.playCol(pivot.column);
    ({ line, endsInWin: lineEndsInWin } = forcedLine(after, solver, search, opts));
  }

  return {
    player,
    outcome,
    moves: checks,
    pivot,
    line,
    lineEndsInWin,
    betterComplete,
    solverFrom,
    someUnchecked: checks.some((m) => m.check === 'none'),
  };
}
