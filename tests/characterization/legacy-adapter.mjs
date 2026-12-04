// Adapter between the characterization tests and the 2023 implementation.
//
// The tests only talk to the functions exported here. When the app is
// migrated, write a new adapter with the same exports on top of the new
// modules and point the tests at it; the test files and their expected
// values should not need to change.
//
// This loads the original source files as they are, without the Vue CLI
// toolchain:
//   - public/agent.js runs in a Node `vm` context with postMessage,
//     setTimeout, console and Math.random replaced.
//   - The <script> block of src/components/ConnectFour.vue is evaluated with
//     its imports stubbed out, and its methods and computed properties are
//     called on a plain object standing in for the component instance.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const agentPath = `${repoRoot}public/agent.js`;
const componentPath = `${repoRoot}src/components/ConnectFour.vue`;

const silentConsole = { log() {}, warn() {}, error() {}, info() {}, debug() {} };

// ---------------------------------------------------------------------------
// Component logic (src/components/ConnectFour.vue)
// ---------------------------------------------------------------------------

function loadComponentDefinition() {
  const sfc = readFileSync(componentPath, 'utf8');
  const match = sfc.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('Could not find <script> block in ConnectFour.vue');
  const script = match[1]
    .replace(/^\s*import\s.*$/gm, '')
    .replace('export default', 'globalThis.__component =');
  class StubWorker {
    postMessage() {}
    terminate() {}
  }
  const context = vm.createContext({
    console: silentConsole,
    Worker: StubWorker,
    toRaw: (x) => x,
    FontAwesomeIcon: {},
    ColorPicker: {},
    PlayerSelector: {},
    DifficultySlider: {},
  });
  vm.runInContext(script, context, { filename: componentPath });
  return context.__component;
}

const componentDefinition = loadComponentDefinition();

/**
 * A plain object that behaves like the component instance for the parts the
 * tests use. Computed properties are getters that recompute on every access
 * (Vue caches them; see README for why that does not matter here).
 */
function componentInstance(game) {
  const instance = componentDefinition.data();
  instance.game = clone(game);
  for (const [name, fn] of Object.entries(componentDefinition.methods)) {
    instance[name] = fn;
  }
  for (const [name, fn] of Object.entries(componentDefinition.computed)) {
    Object.defineProperty(instance, name, { get: () => fn.call(instance) });
  }
  return instance;
}

/** What the UI derives from a board: who has won, whether it is a draw, and the status text. */
export function gameStatus(game) {
  const c = componentInstance(game);
  return {
    p1Wins: c.redWon,
    p2Wins: c.yellowWon,
    tied: c.tied,
    gameOver: c.gameOver,
    victoryText: c.victoryText,
  };
}

/** Row index (0 = top) that a piece dropped in this column lands in, or undefined if the column is full. */
export function landingRow(game, col) {
  return componentInstance(game).getRowForMove(col);
}

/** Whether the UI accepts a drop in this column. */
export function isValidMove(game, col) {
  return componentInstance(game).isValidMove(col);
}

// ---------------------------------------------------------------------------
// AI worker (public/agent.js)
// ---------------------------------------------------------------------------

function loadAgent({ random, realTimers = false } = {}) {
  const posted = [];
  const context = vm.createContext({
    console: silentConsole,
    postMessage: (message) => posted.push(message),
    setTimeout: realTimers ? setTimeout : (fn) => fn(),
  });
  vm.runInContext(readFileSync(agentPath, 'utf8'), context, { filename: agentPath });
  const contextMath = vm.runInContext('Math', context);
  contextMath.random =
    random ??
    (() => {
      throw new Error('agent.js called Math.random but the test did not provide a stub');
    });
  return {
    context,
    posted,
    AlphaBetaPlayer: vm.runInContext('AlphaBetaPlayer', context),
  };
}

/** The worker's own copy of the win check (it is duplicated from the component). */
export function workerIsWinningState(game, playerNum) {
  const { AlphaBetaPlayer } = loadAgent();
  return new AlphaBetaPlayer(1, 2, 1).isWinningState(clone(game), playerNum);
}

/**
 * The column the AI picks, calling the search directly (no message, no delay).
 * `level` is passed exactly as the app passes it: the difficulty slider sends
 * strings "0".."5", the initial value is the number 1, and hints send the number 5.
 * `random` replaces Math.random inside the worker.
 */
export function aiMove(game, { player, other, level, random }) {
  const { AlphaBetaPlayer } = loadAgent({ random });
  return new AlphaBetaPlayer(player, other, level).getAlphaBetaMove(clone(game));
}

/**
 * The AI's static evaluation of a board from `player`'s point of view
 * (+1000 / -1000 for a win / loss, otherwise weighted counts of threats).
 */
export function aiEvaluation(game, { player, other }) {
  const { AlphaBetaPlayer } = loadAgent();
  return new AlphaBetaPlayer(player, other, 1).evaluationFunction(clone(game));
}

/** The search depth the AI actually uses for a difficulty level, given a Math.random value. */
export function aiSearchDepth(game, { level, random }) {
  const { AlphaBetaPlayer } = loadAgent({ random });
  const agent = new AlphaBetaPlayer(1, 2, level);
  agent.getAlphaBetaMove(clone(game));
  return agent.depthLimit;
}

/**
 * Sends the exact message the component sends to the worker and resolves with
 * the posted reply and how long it took. Message shape:
 *   [validMoves, board, playerNumber, otherPlayerNumber, level]
 */
export async function workerRequest(message, { random, realTimers = false } = {}) {
  const agent = loadAgent({ random, realTimers });
  const started = performance.now();
  agent.context.onmessage({ data: clone(message) });
  const deadline = started + 30_000;
  while (agent.posted.length === 0) {
    if (performance.now() > deadline) throw new Error('worker did not reply within 30s');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return { replies: agent.posted, elapsedMs: performance.now() - started };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
