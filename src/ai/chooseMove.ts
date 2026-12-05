// What the worker does with a request, separate from the worker globals so
// tests can run it directly.

import type { Board, Cell } from '../game/board.ts';
import { AlphaBetaPlayer, type Level } from './alphaBeta.ts';

/**
 * The message the component sends:
 *   [validMoves, board, playerNumber, otherPlayerNumber, level]
 * validMoves is not used; the AI works out legal moves from the board.
 */
export type AgentRequest = [validMoves: number[], board: Board, player: Cell, other: Cell, level: Level];

/** The reply: a column, or undefined if the board is full. */
export type AgentReply = number | undefined;

/** How long the AI waits before searching, so its moves don't appear instantly. */
export const THINKING_DELAY_MS = 500;

export interface ChooseMoveOptions {
  post: (move: AgentReply) => void;
  delay?: (ms: number) => Promise<void>;
  random?: () => number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function chooseMove(
  [, board, player, other, level]: AgentRequest,
  { post, delay = sleep, random = Math.random }: ChooseMoveOptions,
): Promise<void> {
  await delay(THINKING_DELAY_MS);
  const agent = new AlphaBetaPlayer(player, other, level, random);
  post(agent.getAlphaBetaMove(board));
}
