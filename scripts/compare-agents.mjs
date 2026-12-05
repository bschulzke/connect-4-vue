// Plays two versions of the AI against each other. Each version is either a
// TypeScript module exporting AlphaBetaPlayer (src/ai/alphaBeta.ts) or a
// 2023-style agent.js script defining it as a global.
//
//   node scripts/compare-agents.mjs src/ai/alphaBeta.ts /path/to/other/alphaBeta.ts --depths 2,3,4
//
// To compare with the AI from before the Vite migration:
//
//   git show 04a0a7c:public/agent.js > /tmp/agent-2023.js
//   node scripts/compare-agents.mjs src/ai/alphaBeta.ts /tmp/agent-2023.js
//
// A copy of a .ts module must sit where its relative imports resolve (for
// example in a git worktree). On Node versions before 22.18, add
// --experimental-strip-types before the script path.
//
// Every game starts from one of the 49 two-move openings (each player's first
// move in each column), and each opening is played twice so both agents get
// both colours: 98 games per depth. Both agents search at the same depth with
// Math.random stubbed to 0, so they never skip moves and each game is
// deterministic. Wins are checked independently of agent.js.

import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import vm from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const COLS = 7;
const ROWS = 6;

async function loadAgentClass(path) {
  if (path.endsWith('.ts')) {
    const { AlphaBetaPlayer } = await import(pathToFileURL(resolve(path)).href);
    return class extends AlphaBetaPlayer {
      constructor(player, other, depth) {
        super(player, other, depth, () => 0);
      }
    };
  }
  const context = vm.createContext({ console: { log() {} }, postMessage() {}, setTimeout: (fn) => fn() });
  vm.runInContext(readFileSync(path, 'utf8'), context, { filename: path });
  vm.runInContext('Math.random = () => 0', context);
  return vm.runInContext('AlphaBetaPlayer', context);
}

function winner(board) {
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const p = board[c][r];
      if (!p) continue;
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        let k = 1;
        while (k < 4) {
          const cc = c + k * dc;
          const rr = r + k * dr;
          if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS || board[cc][rr] !== p) break;
          k++;
        }
        if (k === 4) return p;
      }
    }
  }
  return 0;
}

function drop(board, col, player) {
  const row = board[col].lastIndexOf(0);
  if (row < 0) throw new Error(`illegal move: column ${col} is full`);
  board[col][row] = player;
}

/** Plays one game. Returns 1 or 2 for the winning player number, 0 for a draw. */
function playGame(P1Class, P2Class, depth, opening) {
  const board = Array.from({ length: COLS }, () => Array(ROWS).fill(0));
  let player = 1;
  for (const col of opening) {
    drop(board, col, player);
    player = 3 - player;
  }
  for (;;) {
    const w = winner(board);
    if (w) return w;
    if (board.every((col) => col[0] !== 0)) return 0;
    const AgentClass = player === 1 ? P1Class : P2Class;
    const move = new AgentClass(player, 3 - player, depth).getAlphaBetaMove(JSON.parse(JSON.stringify(board)));
    if (!Number.isInteger(move) || move < 0 || move >= COLS || board[move][0] !== 0) {
      throw new Error(`agent playing ${player} returned illegal move ${move}`);
    }
    drop(board, move, player);
    player = 3 - player;
  }
}

if (isMainThread) {
  const args = process.argv.slice(2);
  const [pathA, pathB] = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
  const depthsArg = args[args.indexOf('--depths') + 1];
  const depths = args.includes('--depths') ? depthsArg.split(',').map(Number) : [2, 3, 4];
  if (!pathA || !pathB) {
    console.error('usage: node scripts/compare-agents.mjs <agentA.ts|.js> <agentB.ts|.js> [--depths 2,3,4]');
    process.exit(2);
  }

  const jobs = [];
  for (const depth of depths) {
    for (let a = 0; a < COLS; a++) {
      for (let b = 0; b < COLS; b++) {
        jobs.push({ depth, opening: [a, b], aIsP1: true });
        jobs.push({ depth, opening: [a, b], aIsP1: false });
      }
    }
  }

  const results = [];
  let next = 0;
  const started = Date.now();
  const threads = Math.max(1, Math.min(availableParallelism(), jobs.length));
  await Promise.all(
    Array.from({ length: threads }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { pathA, pathB } });
      const send = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate().then(resolve));
      worker.on('message', (r) => { results.push(r); send(); });
      worker.on('error', reject);
      send();
    })),
  );

  console.log(`A = ${pathA}\nB = ${pathB}\n`);
  console.log('depth  games  A wins  draws  B wins   A as P1 (W-D-L)   A as P2 (W-D-L)');
  for (const depth of depths) {
    const rs = results.filter((r) => r.depth === depth);
    const count = (list, outcome) => list.filter((r) => r.outcome === outcome).length;
    const line = (list) => `${count(list, 'A')}-${count(list, 'draw')}-${count(list, 'B')}`;
    const asP1 = rs.filter((r) => r.aIsP1);
    const asP2 = rs.filter((r) => !r.aIsP1);
    console.log(
      `${String(depth).padStart(5)}  ${String(rs.length).padStart(5)}  ${String(count(rs, 'A')).padStart(6)}  ` +
      `${String(count(rs, 'draw')).padStart(5)}  ${String(count(rs, 'B')).padStart(6)}   ${line(asP1).padEnd(16)}  ${line(asP2)}`,
    );
  }
  console.log(`\n${results.length} games in ${((Date.now() - started) / 1000).toFixed(0)} s`);
} else {
  const A = await loadAgentClass(workerData.pathA);
  const B = await loadAgentClass(workerData.pathB);
  parentPort.on('message', ({ depth, opening, aIsP1 }) => {
    const w = aIsP1 ? playGame(A, B, depth, opening) : playGame(B, A, depth, opening);
    const aNumber = aIsP1 ? 1 : 2;
    const outcome = w === 0 ? 'draw' : w === aNumber ? 'A' : 'B';
    parentPort.postMessage({ depth, opening, aIsP1, outcome });
  });
}
