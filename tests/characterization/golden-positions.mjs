// Positions come from seeded random play (24 positions, 6-23 moves in, none decided yet).
// Each entry: the board (top row first), the side to move, and the column the AI
// picks at each difficulty level 0-5 with Math.random = 0.
//
// First recorded from the 2023 code (master 642463b), with the move at
// difficulty "3" and the old evaluation's score. Re-recorded for the scoring fix
// (branch fix-evaluation-heuristic: 4 moves and 23 scores changed), and again
// for the AI overhaul (December 2026, branch feat/ai-levels): the scores went
// with the old evaluation, and the move is now recorded at every level. At
// level 3, 4 of the 24 moves changed (#4 1->2, #11 5->2, #12 1->4, #15 2->3).
// Re-recorded once more for the novice fix (branch fix/novice-open-three: the
// search now sees a double threat a move earlier): level 5 #12 3->4, #18 4->3.
// Old values are in git history.
//
// Don't regenerate these to make a refactor pass: they are the reference it is
// checked against.

export const goldenPositions = [
  { rows: ['.......', '.......', '.......', '.......', '..1..2.', '111..22'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '.......', '...1...', '...22.1', '1122112'], player: 2, moves: [2, 2, 2, 2, 2, 2] },
  { rows: ['......1', '......2', '......1', '....1.2', '.1..1.1', '22.2221'], player: 1, moves: [2, 2, 2, 2, 2, 2] },
  { rows: ['.......', '.......', '22.....', '11.1...', '22.2.1.', '11.1212'], player: 2, moves: [2, 2, 2, 2, 2, 2] },
  { rows: ['.......', '.......', '.......', '.......', '..12...', '.221112'], player: 1, moves: [3, 3, 3, 2, 3, 6] },
  { rows: ['.......', '.......', '..1.2..', '.21.2..', '.1211..', '12112.2'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '....2..', '....1..', '..1222.', '.111212', '1212211'], player: 2, moves: [6, 6, 6, 6, 6, 6] },
  { rows: ['.....1.', '.1...2.', '.12.221', '.12.111', '.21.222', '.11.122'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.1.....', '.2.....', '.1..1..', '.2.2221', '1212112', '2121121'], player: 2, moves: [2, 2, 2, 2, 2, 2] },
  { rows: ['.......', '.......', '...1...', '1..2.1.', '2212.2.', '1221112'], player: 1, moves: [3, 3, 1, 1, 1, 1] },
  { rows: ['.......', '2......', '1......', '2....1.', '12.1221', '1121221'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '.......', '.......', '..1.2..', '..11212'], player: 2, moves: [4, 4, 4, 2, 2, 2] },
  { rows: ['.......', '.......', '.......', '..2....', '21112.2', '1112212'], player: 1, moves: [3, 3, 3, 4, 3, 4] },
  { rows: ['.......', '.......', '.......', '.11....', '122.22.', '121112.'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '1......', '1......', '2......', '2.12211'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '.......', '.......', '1.21.2.', '2121211'], player: 2, moves: [2, 2, 3, 3, 3, 3] },
  { rows: ['....2..', '....2..', '.11.1..', '.21.2..', '.22.22.', '111.112'], player: 1, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '.......', '11.21..', '22211.2', '1212211'], player: 2, moves: [4, 4, 4, 4, 4, 4] },
  { rows: ['.......', '.......', '......2', '122...2', '21112.1', '2121112'], player: 1, moves: [3, 3, 3, 3, 2, 3] },
  { rows: ['.......', '.......', '.......', '...2...', '...111.', '1.2221.'], player: 2, moves: [1, 1, 1, 1, 1, 1] },
  { rows: ['1......', '1....1.', '2.1..2.', '112..1.', '222.212', '2111212'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '.......', '.......', '12.....', '11.21.2'], player: 2, moves: [3, 3, 0, 3, 3, 1] },
  { rows: ['.......', '.......', '2......', '1.22...', '1212211', '1112221'], player: 1, moves: [3, 3, 3, 3, 3, 3] },
  { rows: ['.......', '.......', '.......', '.......', '.1.....', '222.111'], player: 2, moves: [3, 3, 3, 3, 3, 3] },
];
