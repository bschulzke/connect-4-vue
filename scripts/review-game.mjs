// Prints the review of a game for one player (see src/ai/review.ts).
//
//   node scripts/review-game.mjs <columns> <player>
//
// <columns> are the moves in order, Player One first, as digits 1-7 (so
// "4453" is columns 4, 4, 5, 3 as players count them); <player> is 1 or 2.
//
//   node scripts/review-game.mjs 4434215 2

import { reviewGame } from '../src/ai/review.ts';

const [sequence, who] = process.argv.slice(2);
if (!/^[1-7]+$/.test(sequence ?? '') || !['1', '2'].includes(who)) {
  console.error('usage: node scripts/review-game.mjs <columns 1-7> <player 1|2>');
  process.exit(2);
}
const moves = [...sequence].map((d) => Number(d) - 1);
const started = Date.now();
const review = reviewGame(moves, Number(who));
const col = (c) => c + 1;
const value = { 1: 'win', 0: 'draw', '-1': 'loss' };

console.log(`Player ${who}: ${review.outcome} (${moves.length} moves, reviewed in ${Date.now() - started} ms)`);
for (const m of review.moves) {
  let verdict;
  if (m.check === 'solver') verdict = `${value[m.before]} -> ${value[m.after]}`;
  else if (m.check === 'short-range') verdict = m.lossIn === null ? 'no quick loss' : `loses in ${m.lossIn}`;
  else verdict = 'not checked';
  const mark = m.mistake ? '  MISTAKE' : '';
  const pivot = review.pivot?.ply === m.ply ? '  <- pivot' : '';
  console.log(`  move ${m.ply + 1}: column ${col(m.column)}  [${m.check}] ${verdict}${mark}${pivot}`);
}
if (review.pivot) {
  const better = review.pivot.better.map(col).join(', ');
  console.log(`Better: column ${better || '?'}${review.betterComplete ? '' : ' (maybe others)'}`);
  if (review.line.length) {
    console.log(`Then: ${review.line.map(col).join(', ')}${review.lineEndsInWin ? ' (wins)' : ' ...'}`);
  }
} else if (review.outcome !== 'won') {
  console.log('No decisive mistake found.');
}
if (review.solverFrom !== null && review.solverFrom > 0) {
  console.log(`Moves before move ${review.solverFrom + 1} were checked for quick losses only.`);
}
