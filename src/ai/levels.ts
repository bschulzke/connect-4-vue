// The difficulty levels: how the AI picks a column at levels 0-5.
//
//   0-1  A novice. It doesn't search: it builds its own lines, likes the
//        centre and keeps half an eye on its opponent's lines. It notices an
//        immediate win, a threat to block, or a move that would give its
//        opponent two threats at once (an open three on the bottom row, say)
//        only some of the time, and diagonals least often, as beginners do.
//        Sometimes it plays right under a cell where its opponent would win.
//   2-4  Alpha-beta search with a heuristic evaluation (search.ts), deeper at
//        each level, choosing among the moves at random with weaker moves
//        less likely (a softmax whose temperature falls with the level).
//        Level 2 is the bridge from the novices: on some turns it plays a
//        hasty move the way level 1 would, so it can still slip, though far
//        less often. From level 3 up it never misses a win in one or a
//        needed block.
//   5    Perfect play once the solver can settle the position within a node
//        budget (from about the middle of the game); before that, a deep
//        search. Always opens in the centre.
//
// Randomness: every random choice calls `random()` and takes the "best"
// branch when it returns 0, so random = () => 0 plays each level without
// deliberate mistakes, and random = () => 0.99 makes every mistake the level
// allows (it misses whatever it can miss and chooses from the far end of its
// preferences).

import type { Board, Cell } from '../game/board.ts';
import { COLUMN_ORDER, HEIGHT, Position, WIDTH } from './bitboard.ts';
import { NodeLimitReached, Search, WIN } from './search.ts';
import { SearchLimitReached, Solver } from './solver.ts';

/** Difficulty level as the app sends it: "0".."5" from the slider, or a number. */
export type Level = number | string;

type Direction = 'vertical' | 'horizontal' | 'diagonal';

interface NoviceLevel {
  kind: 'novice';
  /** Chance of noticing an immediate win, by the direction of the line. */
  seeWin: Record<Direction, number>;
  /** Chance of noticing an opponent's immediate win (and blocking it). */
  seeThreat: Record<Direction, number>;
  /**
   * Chance of noticing a move that would give the opponent two immediate
   * wins at once (and taking that cell first), by the direction of the
   * threatened lines.
   */
  seeFork: Record<Direction, number>;
  /** Chance of noticing that a move would let the opponent win at once. */
  seeTrap: number;
  /** Softmax temperature over the novice's move preferences. */
  temperature: number;
}

interface SearchLevel {
  kind: 'search';
  /** Plies searched, counting the move itself. */
  depth: number;
  /** Softmax temperature over search scores (evaluation units). */
  temperature: number;
  /**
   * Chance, each turn, of a hasty move: playing as level 1 does (no search)
   * instead. 0 or absent for a level that is always careful.
   */
  hasty?: number;
}

interface PerfectLevel {
  kind: 'perfect';
}

type LevelSpec = NoviceLevel | SearchLevel | PerfectLevel;

export const LEVELS: readonly LevelSpec[] = [
  {
    kind: 'novice',
    seeWin: { vertical: 0.6, horizontal: 0.45, diagonal: 0.15 },
    seeThreat: { vertical: 0.5, horizontal: 0.35, diagonal: 0.1 },
    seeFork: { vertical: 0.5, horizontal: 0.6, diagonal: 0.15 },
    seeTrap: 0.1,
    temperature: 3,
  },
  {
    kind: 'novice',
    seeWin: { vertical: 0.95, horizontal: 0.85, diagonal: 0.55 },
    seeThreat: { vertical: 0.95, horizontal: 0.9, diagonal: 0.5 },
    seeFork: { vertical: 0.9, horizontal: 0.9, diagonal: 0.45 },
    seeTrap: 0.5,
    temperature: 1.5,
  },
  { kind: 'search', depth: 2, temperature: 14, hasty: 0.25 },
  { kind: 'search', depth: 4, temperature: 10 },
  { kind: 'search', depth: 6, temperature: 3 },
  { kind: 'perfect' },
];

/**
 * Level 5 asks the solver only from this many stones on: earlier it almost
 * never settles a position within its budget, and the attempt costs time.
 */
export const SOLVER_MIN_STONES = 10;
/** Nodes the solver may use for one move before level 5 falls back to search. */
export const SOLVER_NODE_BUDGET = 1_000_000;
/** Nodes the fallback search may use for one move (iterative deepening). */
export const SEARCH_NODE_BUDGET = 800_000;

// One search and one solver per worker, reset before every move so that a
// move depends only on the board, the level and `random`.
let search: Search | undefined;
let solver: Solver | undefined;
const getSearch = () => (search ??= new Search());
const getSolver = () => (solver ??= new Solver({ tableEntries: 1 << 20 }));

/**
 * Picks among columns by score: sorted best first (ties towards the centre),
 * weights exp((score - best) / temperature), and `random()` walks the
 * cumulative weights, so 0 always gives the best column.
 */
function softmax(scores: (number | null)[], temperature: number, random: () => number): number {
  let cols = COLUMN_ORDER.filter((c) => scores[c] !== null);
  cols.sort((a, b) => (scores[b] as number) - (scores[a] as number));
  const best = scores[cols[0]] as number;
  // A forced result found by search is never left to chance: with a win,
  // take the quickest; when every move loses, put it off longest.
  if (Math.abs(best) > WIN / 2) cols = cols.filter((c) => scores[c] === best);
  const weights = cols.map((c) => (temperature > 0 ? Math.exp(((scores[c] as number) - best) / temperature) : c === cols[0] ? 1 : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  let target = random() * total;
  for (let i = 0; i < cols.length; i++) {
    target -= weights[i];
    if (target < 0) return cols[i];
  }
  return cols[cols.length - 1];
}

// ---------------------------------------------------------------- novice ---

const DIRECTIONS: [Direction, number, number][] = [
  ['vertical', 0, 1],
  ['horizontal', 1, 0],
  ['diagonal', 1, 1],
  ['diagonal', 1, -1],
];

/** Row (0 = bottom) a stone dropped in `col` lands on, or -1 if full. */
function landing(board: Board, col: number): number {
  for (let row = HEIGHT - 1; row >= 0; row--) if (board[col][row] === 0) return HEIGHT - 1 - row;
  return -1;
}

/** The cell at column c, row r counting from the bottom; -1 off the board. */
function at(board: Board, c: number, r: number): number {
  if (c < 0 || c >= WIDTH || r < 0 || r >= HEIGHT) return -1;
  return board[c][HEIGHT - 1 - r];
}

/** Directions in which `player` dropping in `col` completes four. */
function winningDirections(board: Board, col: number, player: Cell): Direction[] {
  const r = landing(board, col);
  if (r < 0) return [];
  const found: Direction[] = [];
  for (const [name, dc, dr] of DIRECTIONS) {
    let count = 1;
    for (const sign of [1, -1]) {
      for (let k = 1; k < 4 && at(board, col + sign * k * dc, r + sign * k * dr) === player; k++) count++;
    }
    if (count >= 4 && !found.includes(name)) found.push(name);
  }
  return found;
}

/**
 * How much a novice likes a column: the centre, the open lines through the
 * landing cell that it would be building (more of its own stones, more
 * liking), and, less, the opponent's open lines it would be getting in the
 * way of.
 */
function noviceScore(board: Board, col: number, player: Cell): number {
  const r = landing(board, col);
  let score = 3 - Math.abs(col - 3);
  for (const [, dc, dr] of DIRECTIONS) {
    // every window of four along this direction that contains the cell
    for (let start = -3; start <= 0; start++) {
      let mine = 0;
      let theirs = 0;
      let onBoard = true;
      for (let k = 0; k < 4; k++) {
        if (start + k === 0) continue;
        const v = at(board, col + (start + k) * dc, r + (start + k) * dr);
        if (v === -1) onBoard = false;
        else if (v === player) mine++;
        else if (v !== 0) theirs++;
      }
      if (!onBoard) continue;
      // A window this move would complete, or block from completing, counts
      // for little: the novice only takes a win, or blocks one, when it
      // notices (steps 1 and 2 of noviceMove).
      if (theirs === 0) score += [0.5, 1.5, 3, 0.5][mine];
      else if (mine === 0) score += [0, 0.25, 1, 0][theirs];
    }
  }
  return score;
}

/**
 * If `player` dropping in `col` would leave them two or more immediate wins
 * (in different columns), the directions of those winning lines; else none.
 */
function forkDirections(board: Board, col: number, player: Cell): Direction[] {
  const r = landing(board, col);
  if (r < 0 || winningDirections(board, col, player).length) return [];
  const after = board.map((column) => column.slice());
  after[col][HEIGHT - 1 - r] = player;
  const dirs = new Set<Direction>();
  let wins = 0;
  for (let c = 0; c < WIDTH; c++) {
    const found = winningDirections(after, c, player);
    if (found.length) {
      wins++;
      found.forEach((d) => dirs.add(d));
    }
  }
  return wins >= 2 ? [...dirs] : [];
}

function noviceMove(board: Board, player: Cell, spec: NoviceLevel, random: () => number): number {
  const other = (3 - player) as Cell;
  const legal = COLUMN_ORDER.filter((c) => landing(board, c) >= 0);

  // 1. An immediate win, if it notices one.
  for (const col of legal) {
    const dirs = winningDirections(board, col, player);
    if (dirs.length && dirs.some((d) => random() < spec.seeWin[d])) return col;
  }
  // 2. A block, if it notices the threat.
  for (const col of legal) {
    const dirs = winningDirections(board, col, other);
    if (dirs.length && dirs.some((d) => random() < spec.seeThreat[d])) return col;
  }
  // 3. A cell that would give the opponent two threats at once, if it notices.
  for (const col of legal) {
    const dirs = forkDirections(board, col, other);
    if (dirs.length && dirs.some((d) => random() < spec.seeFork[d])) return col;
  }
  // 4. Its own plans, avoiding moves that hand over a win if it notices.
  let candidates = legal;
  if (random() < spec.seeTrap) {
    const safe = legal.filter((col) => {
      const r = landing(board, col);
      if (r + 1 >= HEIGHT) return true;
      const above = board.map((column) => column.slice());
      above[col][HEIGHT - 1 - r] = player;
      return winningDirections(above, col, other).length === 0;
    });
    if (safe.length) candidates = safe;
  }
  const scores: (number | null)[] = Array(WIDTH).fill(null);
  for (const col of candidates) scores[col] = noviceScore(board, col, player);
  return softmax(scores, spec.temperature, random);
}

// --------------------------------------------------------------- perfect ---

/** Solver values (1 win, 0 draw, -1 loss) for each column, or null if over budget. */
function solveMoves(position: Position): (number | null)[] | null {
  const s = getSolver();
  s.reset();
  s.nodeLimit = SOLVER_NODE_BUDGET;
  const values: (number | null)[] = Array(WIDTH).fill(null);
  try {
    for (const col of COLUMN_ORDER) {
      if (!position.canPlay(col)) continue;
      if (position.isWinningMove(col)) {
        values[col] = 1;
        continue;
      }
      const next = position.clone();
      next.playCol(col);
      values[col] = 0 - s.solve(next, true);
    }
  } catch (e) {
    if (e instanceof SearchLimitReached) return null;
    throw e;
  }
  return values;
}

/** Search scores from the deepest search that finishes within the node budget. */
function deepScores(position: Position, maxDepth: number): (number | null)[] {
  const s = getSearch();
  s.reset();
  s.nodeLimit = SEARCH_NODE_BUDGET;
  let scores = s.scoreMoves(position, 2);
  for (let depth = 4; depth <= maxDepth; depth += 2) {
    try {
      scores = s.scoreMoves(position, depth);
    } catch (e) {
      if (e instanceof NodeLimitReached) break;
      throw e;
    }
    if (scores.some((v) => v !== null && Math.abs(v) > WIN / 2)) break; // a forced result is known
  }
  return scores;
}

function perfectMove(position: Position, random: () => number): number {
  if (position.moves === 0) return 3;
  const values = position.moves >= SOLVER_MIN_STONES ? solveMoves(position) : null;
  const scores = deepScores(position, WIDTH * HEIGHT - position.moves);
  if (values) {
    // Keep only the moves with the best game-theoretic value; among those,
    // prefer the search's favourite.
    const best = Math.max(...values.filter((v): v is number => v !== null));
    return softmax(
      scores.map((s, c) => (values[c] === best ? s : null)),
      1,
      random,
    );
  }
  return softmax(scores, 1, random);
}

// ------------------------------------------------------------------ main ---

/** The column the AI plays for `player` at `level`, or undefined if the board is full. */
export function pickMove(board: Board, player: Cell, level: Level, random: () => number = Math.random): number | undefined {
  const index = Math.min(LEVELS.length - 1, Math.max(0, Math.floor(Number(level)) || 0));
  const spec = LEVELS[index];
  const position = Position.fromBoard(board, player);
  if (position.moves === WIDTH * HEIGHT || !COLUMN_ORDER.some((c) => position.canPlay(c))) return undefined;

  if (spec.kind === 'novice') return noviceMove(board, player, spec, random);
  if (spec.kind === 'perfect') return perfectMove(position, random);

  if (position.moves === 0 && index >= 3) return 3;
  // A hasty turn. random() below 1 - hasty means careful, so 0 never is hasty.
  if (spec.hasty && random() >= 1 - spec.hasty) return noviceMove(board, player, LEVELS[1] as NoviceLevel, random);
  const s = getSearch();
  s.reset();
  s.nodeLimit = Number.POSITIVE_INFINITY;
  return softmax(s.scoreMoves(position, spec.depth), spec.temperature, random);
}
