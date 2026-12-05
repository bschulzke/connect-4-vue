// Alpha-beta search AI, ported from public/agent.js (2023).
//
// Randomness: `random` (Math.random by default) is called once to pick the
// search depth, then, at level 0 only, once per candidate move to decide
// whether to skip it. So a stub returning 0 means "base depth, never skip"
// and 0.99 means "last depth option, always skip".

import {
  type Board,
  type Cell,
  cloneBoard,
  columnStrings,
  diagonalStrings,
  getValidMoves,
  isWinningState,
  makeMove,
  rowStrings,
} from '../game/board.ts';

/** Difficulty level as the app sends it: "0".."5" from the slider, or a number. */
export type Level = number | string;

export class AlphaBetaPlayer {
  readonly playerNumber: Cell;
  readonly otherPlayerNumber: Cell;
  /** Base depth until a move is chosen, then the depth actually searched. */
  depthLimit: number;
  /** Level 0 only: a move is skipped when floor(random * 10) is above this. */
  readonly probBadMove: number | undefined;
  private readonly random: () => number;

  constructor(playerNumber: Cell, otherPlayerNumber: Cell, level: Level, random: () => number = Math.random) {
    this.playerNumber = playerNumber;
    this.otherPlayerNumber = otherPlayerNumber;
    this.random = random;
    const depth = Number(level);
    if (depth < 1) {
      this.probBadMove = 5 + depth;
      this.depthLimit = 1;
    } else {
      this.depthLimit = depth;
    }
  }

  /** The column to play, or undefined if the board is full. */
  getAlphaBetaMove(board: Board): number | undefined {
    let possibleDepths: number[] = [this.depthLimit];
    if (this.depthLimit < 5) {
      possibleDepths.push(this.depthLimit + 1);
    }
    if (this.depthLimit > 1) {
      possibleDepths.push(this.depthLimit - 1);
    }
    if (this.probBadMove) {
      possibleDepths = [2];
    }

    this.depthLimit = possibleDepths[Math.floor(this.random() * possibleDepths.length)];

    let alpha = Number.NEGATIVE_INFINITY;
    const beta = Number.POSITIVE_INFINITY;
    const moves = getValidMoves(board);
    let bestMove: [number | undefined, number] = [moves[0], Number.NEGATIVE_INFINITY];

    for (const move of moves) {
      const newBoard = cloneBoard(board);
      makeMove(newBoard, move, this.playerNumber);
      const utility = this.abRecursive(newBoard, alpha, beta, this.depthLimit, this.otherPlayerNumber);

      if (this.probBadMove) {
        const roll = Math.floor(this.random() * 10);
        if (roll > this.probBadMove) {
          // Deliberately skip this move. This runs before the winning-move
          // check below, so level 0 can pass up a win.
          continue;
        }
      }

      if (isWinningState(newBoard, this.playerNumber)) {
        return move;
      }

      if (utility > bestMove[1]) {
        bestMove = [move, utility];
        alpha = utility;
      }

      // Break ties towards the centre column.
      if (utility === bestMove[1] && Math.abs(move - 3) < Math.abs((bestMove[0] as number) - 3)) {
        bestMove = [move, utility];
        alpha = utility;
      }
    }

    return bestMove[0];
  }

  abRecursive(board: Board, alpha: number, beta: number, depth: number, currPlayerNumber: Cell): number {
    if (
      depth === 0 ||
      isWinningState(board, this.playerNumber) ||
      isWinningState(board, this.otherPlayerNumber)
    ) {
      return this.evaluationFunction(board);
    }

    if (currPlayerNumber === this.playerNumber) {
      // maximizing
      let v = Number.NEGATIVE_INFINITY;
      for (const move of getValidMoves(board)) {
        const newBoard = cloneBoard(board);
        makeMove(newBoard, move, currPlayerNumber);
        v = Math.max(v, this.abRecursive(newBoard, alpha, beta, depth - 1, this.otherPlayerNumber));
        if (v > beta) {
          break;
        }
        alpha = Math.max(alpha, v);
      }
      return v;
    } else {
      // minimizing
      let v = Number.POSITIVE_INFINITY;
      for (const move of getValidMoves(board)) {
        const newBoard = cloneBoard(board);
        makeMove(newBoard, move, currPlayerNumber);
        v = Math.min(v, this.abRecursive(newBoard, alpha, beta, depth - 1, this.playerNumber));
        if (v < alpha) {
          break;
        }
        beta = Math.min(beta, v);
      }
      return v;
    }
  }

  evaluationFunction(board: Board): number {
    if (isWinningState(board, this.otherPlayerNumber)) {
      return -1000;
    }
    if (isWinningState(board, this.playerNumber)) {
      return 1000;
    }

    const primaryThreats = this.countPrimaryThreats(board, this.playerNumber, this.otherPlayerNumber);
    const secondaryThreats = this.countSecondaryThreats(board, this.playerNumber, this.otherPlayerNumber);

    return primaryThreats + secondaryThreats;
  }

  // The order of the additions below matters: evaluation scores are pinned
  // exactly by tests, and floating-point addition is not associative.

  countPrimaryThreats(board: Board, p: Cell, o: Cell): number {
    let utility = 0;

    utility += this.countThreats(board, `${p}${p}${p}0`);
    utility += this.countThreats(board, `0${p}${p}${p}`);
    utility += this.countThreats(board, `${p}0${p}${p}`);
    utility += this.countThreats(board, `${p}${p}0${p}`);
    utility += 20 * this.countThreats(board, `0${p}${p}${p}0`);

    utility -= this.countThreats(board, `${o}${o}${o}0`);
    utility -= this.countThreats(board, `0${o}${o}${o}`);
    utility -= this.countThreats(board, `${o}0${o}${o}`);
    utility -= this.countThreats(board, `${o}${o}0${o}`);
    utility -= 20 * this.countThreats(board, `0${o}${o}${o}0`);

    return utility;
  }

  countSecondaryThreats(board: Board, p: Cell, o: Cell): number {
    let utility = 0;

    utility += 0.1 * this.countThreats(board, `${p}${p}0`);
    utility += 0.1 * this.countThreats(board, `0${p}${p}`);
    utility += 0.1 * this.countThreats(board, `${p}0${p}`);
    utility += 0.5 * this.countThreats(board, `0${p}0${p}0`);
    utility += 0.5 * this.countThreats(board, `0${p}${p}0`);

    utility -= 0.1 * this.countThreats(board, `${o}${o}0`);
    utility -= 0.1 * this.countThreats(board, `0${o}${o}`);
    utility -= 0.1 * this.countThreats(board, `${o}0${o}`);
    utility -= 0.5 * this.countThreats(board, `0${o}0${o}0`);
    utility -= 0.5 * this.countThreats(board, `0${o}${o}0`);

    return utility;
  }

  /**
   * Number of lines containing `threat`. Rows and diagonals count 1 each;
   * columns count 0.2 each.
   */
  countThreats(board: Board, threat: string): number {
    const countLines = (lines: string[]) => lines.filter((line) => line.includes(threat)).length;
    let threatCount = 0;
    threatCount += countLines(rowStrings(board));
    threatCount += 0.2 * countLines(columnStrings(board));
    threatCount += countLines(diagonalStrings(board));
    return threatCount;
  }
}
