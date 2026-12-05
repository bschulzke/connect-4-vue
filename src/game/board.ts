// Board logic shared by the component and the AI worker.
//
// The board is column-major: board[col][row], 7 columns of 6 cells, row 0 at
// the top and row 5 at the bottom. 0 = empty, 1 = player one, 2 = player two.

export type Cell = 0 | 1 | 2;
export type Board = Cell[][];

export const COLS = 7;
export const ROWS = 6;

export function emptyBoard(): Board {
  return Array.from({ length: COLS }, () => Array<Cell>(ROWS).fill(0));
}

export function cloneBoard(board: Board): Board {
  return board.map((col) => col.slice());
}

/** Row a piece dropped in this column lands in, or undefined if the column is full. */
export function getRowForMove(board: Board, col: number): number | undefined {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (board[col][row] === 0) {
      return row;
    }
  }
  return undefined;
}

/** Whether the column has an empty cell (what the UI checks before accepting a drop). */
export function isValidMove(board: Board, col: number): boolean {
  return board[col].includes(0);
}

/** Columns whose top cell is empty, in order (what the AI searches). */
export function getValidMoves(board: Board): number[] {
  const moves: number[] = [];
  for (let c = 0; c < COLS; c++) {
    if (board[c][0] === 0) {
      moves.push(c);
    }
  }
  return moves;
}

/** Drops a piece for `player` in `col`, in place. Does nothing if the column is full. */
export function makeMove(board: Board, col: number, player: Cell): void {
  if (board[col][0] === 0) {
    const row = getRowForMove(board, col);
    if (row !== undefined) {
      board[col][row] = player;
    }
  }
}

export function isFull(board: Board): boolean {
  return board.every((col) => !col.includes(0));
}

export function hasAnyPiece(board: Board): boolean {
  return board.some((col) => col.includes(1) || col.includes(2));
}

// ---------------------------------------------------------------------------
// Lines of the board as strings, for pattern matching. These follow the
// original 2023 algorithm exactly, because the AI's evaluation counts how many
// of these strings contain a pattern and its scores are pinned by tests.
// ---------------------------------------------------------------------------

/** Each column, top to bottom. */
export function columnStrings(board: Board): string[] {
  return board.map((col) => col.join(''));
}

/** Each row, left to right. */
export function rowStrings(board: Board): string[] {
  return board[0].map((_, i) => board.map((col) => col[i]).join(''));
}

/**
 * Diagonals in both directions. Cells off the board come out as "NaN", which
 * never matches a pattern. Works on copies; the board is not modified.
 */
export function diagonalStrings(board: Board): string[] {
  const lines: string[] = [];
  const flipped = board.map((col) => [...col].reverse());
  for (const b of [board, flipped]) {
    lines.push(b.map((col, i) => col[i]).map(Number).join(''));
    for (let i = 1; i <= board[0].length - 3; i++) {
      for (const offset of [i, -i]) {
        lines.push(b.map((col, j) => col[j + offset]).map(Number).join(''));
      }
    }
  }
  return lines;
}

/** Whether `player` has four in a row anywhere on the board. */
export function isWinningState(board: Board, player: number): boolean {
  const win = `${player}${player}${player}${player}`;
  return (
    columnStrings(board).some((line) => line.includes(win)) ||
    rowStrings(board).some((line) => line.includes(win)) ||
    diagonalStrings(board).some((line) => line.includes(win))
  );
}
