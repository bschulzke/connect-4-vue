// Reviews a finished game off the main thread (see review.ts). Started from a
// blob: URL like the AI's worker (imported with ?worker&inline), and only
// after a game ends, so a review never slows the AI's moves.

import { reviewGame, type GameReview } from './review.ts';
import type { Cell } from '../game/board.ts';

export interface ReviewRequest {
  /** The columns played, Player One first. */
  moves: number[];
  /** Whose moves to review. */
  player: Cell;
}

export type ReviewReply = GameReview;

self.onmessage = (event: MessageEvent<ReviewRequest>) => {
  postMessage(reviewGame(event.data.moves, event.data.player) satisfies ReviewReply);
};
