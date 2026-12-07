// What the worker does with a request, separate from the worker globals so
// tests can run it directly.

import type { Board, Cell } from '../game/board.ts';
import { pickMove, type Level } from './levels.ts';

/**
 * The message the component sends:
 *   [validMoves, board, playerNumber, otherPlayerNumber, level]
 * validMoves and otherPlayerNumber are not used; the AI works out legal moves
 * and the opponent from the board.
 */
export type AgentRequest = [validMoves: number[], board: Board, player: Cell, other: Cell, level: Level];

/** The reply: a column, or undefined if the board is full. */
export type AgentReply = number | undefined;

/**
 * The shortest time the AI takes to reply, so its moves don't appear
 * instantly. Time spent searching counts towards it.
 */
export const THINKING_DELAY_MS = 500;

export interface ChooseMoveOptions {
  post: (move: AgentReply) => void;
  delay?: (ms: number) => Promise<void>;
  random?: () => number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function chooseMove(
  [, board, player, , level]: AgentRequest,
  { post, delay = sleep, random = Math.random }: ChooseMoveOptions,
): Promise<void> {
  const started = Date.now();
  const move = pickMove(board, player, level, random);
  await delay(Math.max(0, THINKING_DELAY_MS - (Date.now() - started)));
  post(move);
}
