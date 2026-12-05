// Positions come from seeded random play (24 positions, 6-23 moves in, none decided yet).
// Each entry: the board (top row first), the side to move, the column the AI picks
// at difficulty "3" with Math.random = 0, and the static evaluation of the board
// from the mover's point of view.
//
// First recorded from the 2023 code (master 642463b). Re-recorded once, for the
// scoring fix on branch fix-evaluation-heuristic: 4 of the 24 moves changed
// (#11 2->5, #12 4->1, #14 0->3, #21 0->3) and 23 of the 24 scores changed.
//
// Do not regenerate these from new code during the migration: they are the
// reference it is checked against.

export const goldenPositions = [
  { rows: ['.......', '.......', '.......', '.......', '..1..2.', '111..22'], player: 2, move: 3, score: -1 },
  { rows: ['.......', '.......', '.......', '...1...', '...22.1', '1122112'], player: 2, move: 2, score: 0.8 },
  { rows: ['......1', '......2', '......1', '....1.2', '.1..1.1', '22.2221'], player: 1, move: 2, score: -2.98 },
  { rows: ['.......', '.......', '22.....', '11.1...', '22.2.1.', '11.1212'], player: 2, move: 2, score: -0.22000000000000003 },
  { rows: ['.......', '.......', '.......', '.......', '..12...', '.221112'], player: 1, move: 1, score: -0.1 },
  { rows: ['.......', '.......', '..1.2..', '.21.2..', '.1211..', '12112.2'], player: 2, move: 3, score: -0.62 },
  { rows: ['.......', '....2..', '....1..', '..1222.', '.111212', '1212211'], player: 2, move: 6, score: -0.31999999999999995 },
  { rows: ['.....1.', '.1...2.', '.12.221', '.12.111', '.21.222', '.11.122'], player: 2, move: 3, score: 0.8799999999999999 },
  { rows: ['.1.....', '.2.....', '.1..1..', '.2.2221', '1212112', '2121121'], player: 2, move: 2, score: 3.62 },
  { rows: ['.......', '.......', '...1...', '1..2.1.', '2212.2.', '1221112'], player: 1, move: 1, score: -0.12 },
  { rows: ['.......', '2......', '1......', '2....1.', '12.1221', '1121221'], player: 2, move: 3, score: -0.01999999999999999 },
  { rows: ['.......', '.......', '.......', '.......', '..1.2..', '..11212'], player: 2, move: 5, score: -0.2 },
  { rows: ['.......', '.......', '.......', '..2....', '21112.2', '1112212'], player: 1, move: 1, score: 0.07999999999999999 },
  { rows: ['.......', '.......', '.......', '.11....', '122.22.', '121112.'], player: 2, move: 3, score: 2.1 },
  { rows: ['.......', '.......', '1......', '1......', '2......', '2.12211'], player: 2, move: 3, score: -0.12000000000000001 },
  { rows: ['.......', '.......', '.......', '.......', '1.21.2.', '2121211'], player: 2, move: 2, score: 0 },
  { rows: ['....2..', '....2..', '.11.1..', '.21.2..', '.22.22.', '111.112'], player: 1, move: 3, score: 2.3200000000000003 },
  { rows: ['.......', '.......', '.......', '11.21..', '22211.2', '1212211'], player: 2, move: 4, score: -0.32000000000000006 },
  { rows: ['.......', '.......', '......2', '122...2', '21112.1', '2121112'], player: 1, move: 3, score: -0.2 },
  { rows: ['.......', '.......', '.......', '...2...', '...111.', '1.2221.'], player: 2, move: 1, score: -21.12 },
  { rows: ['1......', '1....1.', '2.1..2.', '112..1.', '222.212', '2111212'], player: 2, move: 3, score: 3.24 },
  { rows: ['.......', '.......', '.......', '.......', '12.....', '11.21.2'], player: 2, move: 3, score: -0.12000000000000001 },
  { rows: ['.......', '.......', '2......', '1.22...', '1212211', '1112221'], player: 1, move: 3, score: -3.22 },
  { rows: ['.......', '.......', '.......', '.......', '.1.....', '222.111'], player: 2, move: 3, score: 0 },
];
