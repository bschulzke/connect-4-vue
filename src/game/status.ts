import { type Board, isFull, isWinningState } from './board.ts';

export interface GameStatus {
  p1Wins: boolean;
  p2Wins: boolean;
  tied: boolean;
  gameOver: boolean;
  victoryText: string;
}

/** Who has won, whether it is a draw, and the text shown above the board. */
export function gameStatus(board: Board): GameStatus {
  const p1Wins = isWinningState(board, 1);
  const p2Wins = isWinningState(board, 2);
  const tied = isFull(board);
  let victoryText = '';
  if (p1Wins) {
    victoryText = 'Player One wins!';
  } else if (p2Wins) {
    victoryText = 'Player Two wins!';
  } else if (tied) {
    victoryText = "Cat's game!";
  }
  return { p1Wins, p2Wins, tied, gameOver: p1Wins || p2Wins || tied, victoryText };
}
