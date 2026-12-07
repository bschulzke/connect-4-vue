// Measures the difficulty curve: every level plays every other level, plus
// two reference bots, with real (seeded) randomness, the way players meet
// them in the app. Reports each pairing's score, a rating per player, and how
// often each one makes mistakes, graded by the perfect solver.
//
//   node scripts/skill-ladder.mjs [--games 100] [--seed 1] [--levels 0,1,2,3,4,5]
//                                 [--ai src/ai/levels.ts] [--grade-nodes 300000] [--json out.json]
//                                 [--baseline path/to/other/ai.ts [--vs-baseline]]
//
// Players:
//   random   picks a legal column uniformly.
//   greedy   takes an immediate win, otherwise blocks an immediate loss,
//            otherwise picks uniformly. A stand-in for a novice who knows the
//            rules and watches for fours, but plans nothing.
//   builder  takes an immediate win, otherwise blocks an immediate loss,
//            otherwise extends its longest line, preferring ends it can play
//            at once and the centre (random among equals). A stand-in for a
//            beginner with one plan, such as centre then along the bottom row.
//   L0..L5   the app's AI at that difficulty level. `--ai` is a module that
//            exports pickMove(board, player, level, random) (as
//            src/ai/levels.ts does) or, for the AI before December 2026, an
//            AlphaBetaPlayer class.
//   old-L0.. the same levels from `--baseline`, another version of the AI
//            (for example the previous one, checked out with `git worktree`).
//            With --vs-baseline, each level plays only its old counterpart
//            (L3 against old-L3, and so on) instead of the full round-robin.
//
// Each pairing plays --games games from the empty board, alternating who
// moves first. Every game has its own seed, so results don't depend on the
// number of threads.
//
// Ratings are Elo-scale Bradley-Terry estimates from all games (a draw counts
// half), anchored at random = 0 (not reported with --vs-baseline, where the
// pairings don't connect into one scale), with one virtual draw per pairing so a
// player that wins every game still gets a finite rating.
//
// Mistakes: the solver gives each position's value for the player to move
// (win, draw or loss). A move is a mistake if it lowers that value (a won
// game becomes drawn or lost, or a drawn game lost). Positions the solver
// can't settle within --grade-nodes are left ungraded; the coverage column
// says how many moves were graded. --grade-nodes 0 turns grading off. Two
// cheap checks run on every move: "missed win" (could win at once and
// didn't) and "allowed win" (left the opponent an immediate win when some
// move didn't, even if that move would only have lost later).
//
// "Slips per game" adds the two: how often, per game, a player hands its
// opponent something a person would notice. It is the closest measure here to
// how a level feels to play against.
//
// Mistake rates aren't comparable across players on their own: stronger
// players reach longer, closer games, with more positions where a move can
// go wrong. Read them alongside the scores.

import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const COLS = 7;
const ROWS = 6;

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseArgs(argv) {
  const opts = {
    games: 100, seed: 1, levels: [0, 1, 2, 3, 4, 5], ai: 'src/ai/levels.ts', gradeNodes: 300000, json: null,
    baseline: null, vsBaseline: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i + 1];
    switch (argv[i]) {
      case '--games': opts.games = Number(value); i++; break;
      case '--seed': opts.seed = Number(value); i++; break;
      case '--levels': opts.levels = value.split(',').map(Number); i++; break;
      case '--ai': opts.ai = value; i++; break;
      case '--grade-nodes': opts.gradeNodes = Number(value); i++; break;
      case '--json': opts.json = value; i++; break;
      case '--baseline': opts.baseline = value; i++; break;
      case '--vs-baseline': opts.vsBaseline = true; break;
      default:
        console.error(`unknown option ${argv[i]}`);
        process.exit(2);
    }
  }
  return opts;
}

// ---------------------------------------------------------------- worker ---

/** Row (0 = bottom) a stone in `col` lands on. */
function landingRow(b, col) {
  return ROWS - 1 - b[col].lastIndexOf(0);
}

/**
 * The builder's liking for `col`: the longest run of its own stones the move
 * makes (times 3), plus 1 for each end of that run it could play at once and
 * 0.5 for each end that is empty but not yet playable. Only runs with room to
 * become four count.
 */
function lineScore(b, col, player) {
  const r = landingRow(b, col);
  const cell = (c, rr) => (c < 0 || c >= COLS || rr < 0 || rr >= ROWS ? -1 : b[c][ROWS - 1 - rr]);
  let best = 0;
  for (const [dc, dr] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    let run = 1;
    let ends = 0;
    let room = 1;
    for (const sign of [1, -1]) {
      let k = 1;
      while (cell(col + sign * k * dc, r + sign * k * dr) === player) { run++; k++; }
      const ec = col + sign * k * dc;
      const er = r + sign * k * dr;
      if (cell(ec, er) === 0) ends += er === 0 || cell(ec, er - 1) !== 0 ? 1 : 0.5;
      // empty or own cells beyond, for room to make four
      let j = k;
      while (j < 4 && (cell(col + sign * j * dc, r + sign * j * dr) === 0 || cell(col + sign * j * dc, r + sign * j * dr) === player)) { room++; j++; }
    }
    room += run - 1;
    if (room >= 4) best = Math.max(best, run * 3 + ends);
  }
  return best;
}

async function loadPickMove(path) {
  const ai = await import(pathToFileURL(resolve(path)).href);
  return ai.pickMove
    ?? ((b, player, level, random) => new ai.AlphaBetaPlayer(player, 3 - player, String(level), random).getAlphaBetaMove(b));
}

async function loadPlayers(aiPath, baselinePath, board) {
  const pickMove = await loadPickMove(aiPath);
  const oldPickMove = baselinePath ? await loadPickMove(baselinePath) : null;

  const legal = (b) => [...Array(COLS).keys()].filter((c) => b[c][0] === 0);
  const winsWith = (b, col, player) => {
    const next = board.cloneBoard(b);
    board.makeMove(next, col, player);
    return board.isWinningState(next, player);
  };

  return (name) => {
    if (name === 'random') return (b, _player, random) => { const m = legal(b); return m[Math.floor(random() * m.length)]; };
    if (name === 'builder') {
      return (b, player, random) => {
        const m = legal(b);
        const win = m.find((c) => winsWith(b, c, player));
        if (win !== undefined) return win;
        const block = m.find((c) => winsWith(b, c, 3 - player));
        if (block !== undefined) return block;
        const scores = m.map((c) => lineScore(b, c, player) - Math.abs(c - 3) * 0.1);
        const best = Math.max(...scores);
        const top = m.filter((_, i) => scores[i] === best);
        return top[Math.floor(random() * top.length)];
      };
    }
    if (name === 'greedy') {
      return (b, player, random) => {
        const m = legal(b);
        const win = m.find((c) => winsWith(b, c, player));
        if (win !== undefined) return win;
        const block = m.find((c) => winsWith(b, c, 3 - player));
        if (block !== undefined) return block;
        return m[Math.floor(random() * m.length)];
      };
    }
    if (name.startsWith('old-L')) {
      const level = Number(name.slice(5));
      return (b, player, random) => oldPickMove(board.cloneBoard(b), player, level, random);
    }
    const level = Number(name.slice(1));
    return (b, player, random) => pickMove(board.cloneBoard(b), player, level, random);
  };
}

async function runWorker() {
  const board = await import(pathToFileURL(resolve('src/game/board.ts')).href);
  const { Position } = await import(pathToFileURL(resolve('src/ai/bitboard.ts')).href);
  const { Solver, SearchLimitReached } = await import(pathToFileURL(resolve('src/ai/solver.ts')).href);
  const playerFor = await loadPlayers(workerData.ai, workerData.baseline, board);
  const solver = new Solver({ tableEntries: 1 << 21 });
  solver.nodeLimit = workerData.gradeNodes;

  /** Win/draw/loss value for the player to move, or null if not settled in time. */
  const value = (position) => {
    if (workerData.gradeNodes <= 0) return null;
    solver.nodes = 0;
    try {
      return solver.solve(position, true);
    } catch (e) {
      if (e instanceof SearchLimitReached) return null;
      throw e;
    }
  };

  parentPort.on('message', ({ a, b, game, seed }) => {
    const random = mulberry32(seed);
    const firstIsA = game % 2 === 0;
    const names = firstIsA ? [a, b] : [b, a];
    const pick = names.map(playerFor);
    const b0 = board.emptyBoard();
    const position = new Position();
    const stats = { [a]: blank(), [b]: blank() };
    let toMove = 1;
    let result = 0; // 1 or 2 for the winner, 0 draw
    const values = [value(position)];
    const movers = [];
    const wonWithMove = [];
    for (;;) {
      const name = names[toMove - 1];
      const s = stats[name];
      const canWin = position.canWinNext();
      const col = pick[toMove - 1](b0, toMove, random);
      if (!Number.isInteger(col) || col < 0 || col >= COLS || b0[col][0] !== 0) {
        throw new Error(`${name} returned illegal move ${col}`);
      }
      // "allowed win": after this move the opponent can win at once, though
      // some other move would have prevented it (judged before moving).
      const buf = new Int32Array(2);
      let avoidable = false;
      if (!canWin) {
        position.nonLosingMoves(buf);
        avoidable = (buf[0] | buf[1]) !== 0;
      }
      const wins = position.isWinningMove(col);
      s.moves++;
      if (canWin && !wins) s.missedWin++;
      position.playCol(col);
      board.makeMove(b0, col, toMove);
      movers.push(name);
      wonWithMove.push(wins);
      if (wins) {
        result = toMove;
        break;
      }
      if (avoidable && position.canWinNext()) s.allowedWin++;
      if (position.moves === ROWS * COLS) break;
      values.push(value(position));
      toMove = 3 - toMove;
    }

    // Grade each move: value before (for the mover) against value after.
    for (let i = 0; i < movers.length; i++) {
      const before = values[i];
      let after;
      if (wonWithMove[i]) after = 1;
      else if (i + 1 === movers.length) after = 0; // filled the board
      else after = values[i + 1] === null ? null : -values[i + 1];
      if (before === null || after === null) continue;
      const s = stats[movers[i]];
      s.graded++;
      if (after < before) s.mistakes++;
    }

    const winnerName = result === 0 ? null : names[result - 1];
    parentPort.postMessage({ a, b, game, winner: winnerName, aFirst: firstIsA, length: position.moves, stats });
  });
}

function blank() {
  return { moves: 0, graded: 0, mistakes: 0, missedWin: 0, allowedWin: 0 };
}

// ------------------------------------------------------------------ main ---

function ratings(players, results) {
  // score[i][j] = points i took from j; n[i][j] = games between them.
  const idx = new Map(players.map((p, i) => [p, i]));
  const k = players.length;
  const score = Array.from({ length: k }, () => Array(k).fill(0));
  const n = Array.from({ length: k }, () => Array(k).fill(0));
  for (const r of results) {
    const i = idx.get(r.a);
    const j = idx.get(r.b);
    n[i][j]++;
    n[j][i]++;
    const s = r.winner === null ? 0.5 : r.winner === r.a ? 1 : 0;
    score[i][j] += s;
    score[j][i] += 1 - s;
  }
  // One virtual draw per pairing.
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      if (i !== j && n[i][j] > 0) {
        n[i][j]++;
        score[i][j] += 0.5;
      }
    }
  }
  let r = Array(k).fill(1);
  for (let iter = 0; iter < 10000; iter++) {
    const next = r.map((ri, i) => {
      let wins = 0;
      let denom = 0;
      for (let j = 0; j < k; j++) {
        if (n[i][j] === 0) continue;
        wins += score[i][j];
        denom += n[i][j] / (ri + r[j]);
      }
      return wins / denom;
    });
    const anchor = next[idx.get('random') ?? 0];
    const scaled = next.map((x) => x / anchor);
    const change = Math.max(...scaled.map((x, i) => Math.abs(Math.log(x / r[i]))));
    r = scaled;
    if (change < 1e-10) break;
  }
  return Object.fromEntries(players.map((p, i) => [p, Math.round(400 * Math.log10(r[i]))]));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const levels = opts.levels.map((l) => `L${l}`);
  const old = opts.baseline ? opts.levels.map((l) => `old-L${l}`) : [];
  const pairs = [];
  if (opts.vsBaseline) {
    if (!opts.baseline) {
      console.error('--vs-baseline needs --baseline');
      process.exit(2);
    }
    opts.levels.forEach((l) => pairs.push([`L${l}`, `old-L${l}`]));
  } else {
    const all = ['random', 'greedy', 'builder', ...levels, ...old];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) pairs.push([all[i], all[j]]);
  }
  const players = [...new Set(pairs.flat())];
  const jobs = [];
  pairs.forEach(([a, b], pair) => {
    for (let game = 0; game < opts.games; game++) {
      jobs.push({ a, b, game, seed: (opts.seed * 1000003 + pair * 10007 + game) | 0 });
    }
  });

  const results = [];
  let next = 0;
  const started = Date.now();
  const threads = Math.max(1, Math.min(availableParallelism(), jobs.length));
  await Promise.all(
    Array.from({ length: threads }, () => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { ai: opts.ai, baseline: opts.baseline, gradeNodes: opts.gradeNodes },
        execArgv: process.execArgv,
      });
      const send = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate().then(done));
      worker.on('message', (r) => { results.push(r); send(); });
      worker.on('error', fail);
      send();
    })),
  );
  const seconds = (Date.now() - started) / 1000;

  // Aggregate.
  const totals = Object.fromEntries(players.map((p) => [p, { ...blank(), games: 0, points: 0 }]));
  const pairScore = {};
  for (const r of results) {
    for (const p of [r.a, r.b]) {
      const t = totals[p];
      for (const key of Object.keys(r.stats[p])) t[key] += r.stats[p][key];
      t.games++;
      t.points += r.winner === null ? 0.5 : r.winner === p ? 1 : 0;
    }
    const key = `${r.a}|${r.b}`;
    pairScore[key] ??= { a: 0, draws: 0, b: 0, aFirst: { w: 0, d: 0, l: 0 } };
    const ps = pairScore[key];
    if (r.winner === r.a) ps.a++;
    else if (r.winner === r.b) ps.b++;
    else ps.draws++;
    if (r.aFirst) {
      if (r.winner === r.a) ps.aFirst.w++;
      else if (r.winner === r.b) ps.aFirst.l++;
      else ps.aFirst.d++;
    }
  }
  const rating = ratings(players, results);

  const pct = (x) => `${(100 * x).toFixed(0)}%`;
  const out = [];
  out.push(`AI: ${opts.ai} · ${opts.games} games per pairing · seed ${opts.seed} · grading up to ${opts.gradeNodes} nodes per position`);
  out.push('');
  const statsRow = (p) => {
    const t = totals[p];
    return `${t.graded ? pct(t.mistakes / t.graded) : 'n/a'} | ${pct(t.graded / t.moves)} | ${t.missedWin} | ${t.allowedWin} | ${((t.missedWin + t.allowedWin) / t.games).toFixed(2)}`;
  };
  if (opts.vsBaseline) {
    // Separate pairings don't connect into one rating scale, so report each on its own.
    out.push('| Level | New score against old | New wins | Draws | Old wins | New: mistakes per graded move | Old: mistakes per graded move | New: slips per game | Old: slips per game |');
    out.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const l of opts.levels) {
      const ps = pairScore[`L${l}|old-L${l}`];
      const t = (p) => (totals[p].graded ? pct(totals[p].mistakes / totals[p].graded) : 'n/a');
      const slips = (p) => ((totals[p].missedWin + totals[p].allowedWin) / totals[p].games).toFixed(2);
      out.push(
        `| ${l} | ${pct((ps.a + ps.draws / 2) / (ps.a + ps.draws + ps.b))} | ${ps.a} | ${ps.draws} | ${ps.b} | ${t(`L${l}`)} | ${t(`old-L${l}`)} | ` +
        `${slips(`L${l}`)} | ${slips(`old-L${l}`)} |`,
      );
    }
  } else {
    out.push('Score of the row player against the column player (a draw counts half):');
    out.push('');
    out.push(`| | ${players.join(' | ')} |`);
    out.push(`| --- | ${players.map(() => '---:').join(' | ')} |`);
    for (const p of players) {
      const cells = players.map((q) => {
        if (p === q) return '';
        const key = pairScore[`${p}|${q}`] ? `${p}|${q}` : `${q}|${p}`;
        const ps = pairScore[key];
        if (!ps) return '';
        const mine = key.startsWith(`${p}|`) ? ps.a : ps.b;
        return pct((mine + ps.draws / 2) / (ps.a + ps.draws + ps.b));
      });
      out.push(`| **${p}** | ${cells.join(' | ')} |`);
    }
    out.push('');
    out.push('| Player | Rating | Score | Mistakes per graded move | Graded | Missed win in one | Allowed win in one | Slips per game |');
    out.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const p of [...players].sort((x, y) => rating[x] - rating[y])) {
      const t = totals[p];
      out.push(`| ${p} | ${rating[p]} | ${pct(t.points / t.games)} | ${statsRow(p)} |`);
    }
  }
  out.push('');
  out.push(`${results.length} games, ${threads} threads, ${seconds.toFixed(0)} s.`);
  console.log(out.join('\n'));

  if (opts.json) {
    writeFileSync(opts.json, JSON.stringify({ opts, rating, totals, pairScore, results }, null, 2));
  }
}

if (isMainThread) await main();
else await runWorker();
