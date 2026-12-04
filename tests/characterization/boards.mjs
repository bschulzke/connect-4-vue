// Board helpers shared by the characterization tests.
//
// The app stores the board column-major: game[col][row], 7 columns of 6 cells,
// row 0 at the top and row 5 at the bottom. 0 = empty, 1 = player one,
// 2 = player two.
//
// Tests write boards as pictures instead: six strings of seven characters,
// top row first, using '.', '1' and '2'.

export const COLS = 7;
export const ROWS = 6;

export function board(...rows) {
  if (rows.length !== ROWS) throw new Error(`expected ${ROWS} rows, got ${rows.length}`);
  const game = Array.from({ length: COLS }, () => Array(ROWS).fill(0));
  rows.forEach((line, r) => {
    if (line.length !== COLS) throw new Error(`row ${r} should have ${COLS} cells: "${line}"`);
    [...line].forEach((ch, c) => {
      game[c][r] = ch === '.' ? 0 : Number(ch);
    });
  });
  return game;
}

export function emptyBoard() {
  return Array.from({ length: COLS }, () => Array(ROWS).fill(0));
}

/** Every set of four cells in a line, as [col, row] pairs: 24 horizontal, 21 vertical, 12 + 12 diagonal. */
export function allWinningLines() {
  const lines = [];
  const directions = {
    horizontal: [1, 0],
    vertical: [0, 1],
    'diagonal down-right': [1, 1],
    'diagonal up-right': [1, -1],
  };
  for (const [kind, [dc, dr]] of Object.entries(directions)) {
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const cells = [0, 1, 2, 3].map((i) => [c + i * dc, r + i * dr]);
        if (cells.every(([cc, rr]) => cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS)) {
          lines.push({ kind, cells });
        }
      }
    }
  }
  return lines;
}

/** Straightforward reference win check, independent of the app's string-matching one. */
export function referenceWinner(game, player) {
  return allWinningLines().some(({ cells }) => cells.every(([c, r]) => game[c][r] === player));
}

/** Small seeded PRNG (mulberry32) for generating test boards. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A legal position reached by random play from an empty board (pieces obey gravity, players alternate). */
export function randomPlayedBoard(rand, moves) {
  const game = emptyBoard();
  let player = 1;
  for (let i = 0; i < moves; i++) {
    const open = [...Array(COLS).keys()].filter((c) => game[c][0] === 0);
    if (open.length === 0) break;
    const col = open[Math.floor(rand() * open.length)];
    const row = game[col].lastIndexOf(0);
    game[col][row] = player;
    player = player === 1 ? 2 : 1;
  }
  return game;
}
