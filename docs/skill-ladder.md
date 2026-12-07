# Skill ladder

`scripts/skill-ladder.mjs` measures the difficulty curve: every level plays every other, plus a random bot and a "greedy" bot (takes wins, blocks immediate losses, otherwise random; a stand-in for a novice who watches for fours but plans nothing). The header of the script explains the ratings and the mistake columns. Mistake rates aren't comparable across players on their own: stronger players reach longer, closer games, with more positions where a move can go wrong.

## Current levels

After the AI overhaul (December 2026, `src/ai/levels.ts`). Recorded with:

```
node scripts/skill-ladder.mjs --games 60 --seed 1
```

With 60 games per pairing, a pairing score has a sampling error of roughly ±13 percentage points (95%).

AI: src/ai/levels.ts · 60 games per pairing · seed 1 · grading up to 300000 nodes per position

Score of the row player against the column player (a draw counts half):

| | random | greedy | L0 | L1 | L2 | L3 | L4 | L5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **random** |  | 2% | 12% | 2% | 0% | 0% | 0% | 0% |
| **greedy** | 98% |  | 55% | 43% | 2% | 0% | 0% | 0% |
| **L0** | 88% | 45% |  | 22% | 10% | 0% | 0% | 0% |
| **L1** | 98% | 57% | 78% |  | 30% | 3% | 0% | 0% |
| **L2** | 100% | 98% | 90% | 70% |  | 18% | 3% | 3% |
| **L3** | 100% | 100% | 100% | 97% | 82% |  | 20% | 5% |
| **L4** | 100% | 100% | 100% | 100% | 98% | 80% |  | 12% |
| **L5** | 100% | 100% | 100% | 100% | 98% | 95% | 88% |  |

| Player | Rating | Score | Mistakes per graded move | Graded | Missed win in one | Allowed win in one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| random | 0 | 2% | 19% | 34% | 41 | 324 |
| L0 | 396 | 24% | 15% | 44% | 60 | 217 |
| greedy | 459 | 28% | 10% | 49% | 0 | 113 |
| L1 | 585 | 38% | 11% | 48% | 27 | 127 |
| L2 | 807 | 55% | 6% | 56% | 0 | 0 |
| L3 | 1079 | 72% | 5% | 59% | 0 | 0 |
| L4 | 1291 | 84% | 4% | 59% | 0 | 0 |
| L5 | 1566 | 97% | 0% | 60% | 0 | 0 |

1680 games, 2 threads, 779 s.

Each level scores 70-88% against the one below it: 78% (level 1 against 0), then 70%, 82%, 80% and 88%. Level 0 scores 45% against the greedy bot and 88% against the random bot. Level 5 scores 95-100% against levels 0-3 and 88% against level 4, and under 0.5% of its graded moves were mistakes (shown as 0%). Its dropped points come from positions the solver couldn’t settle within its budget, mostly in the opening, where it plays a deep search instead.

## New levels against the previous ones

Each new level against the same level of the AI before the overhaul (`master` at 8abfd3a), 30 games each:

```
git worktree add /tmp/c4-master 8abfd3a
node scripts/skill-ladder.mjs --games 30 --seed 1 --baseline /tmp/c4-master/src/ai/alphaBeta.ts --vs-baseline
```

AI: src/ai/levels.ts · 30 games per pairing · seed 1 · grading up to 300000 nodes per position

| Level | New score against old | New wins | Draws | Old wins | New: mistakes per graded move | Old: mistakes per graded move |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 33% | 10 | 0 | 20 | 7% | 7% |
| 1 | 13% | 4 | 0 | 26 | 14% | 7% |
| 2 | 7% | 2 | 0 | 28 | 8% | 5% |
| 3 | 65% | 18 | 3 | 9 | 7% | 9% |
| 4 | 72% | 20 | 3 | 7 | 5% | 6% |
| 5 | 80% | 24 | 0 | 6 | 0% | 2% |

180 games, 2 threads, 392 s.

As intended, levels 0-2 are now easier than before (the old level 2 beat the new one 28 games to 2) and levels 3-5 harder (the new level 5 beat the old one 24 to 6).

## Baseline: before the overhaul

The AI as of `master` at 57479e3, before the AI overhaul. Recorded with:

```
node scripts/skill-ladder.mjs --games 40 --seed 1
```

With 40 games per pairing, a pairing score has a sampling error of roughly ±15 percentage points (95%).

AI: src/ai/alphaBeta.ts · 40 games per pairing · seed 1 · grading up to 300000 nodes per position

Score of the row player against the column player (a draw counts half):

| | random | greedy | L0 | L1 | L2 | L3 | L4 | L5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **random** |  | 3% | 5% | 0% | 0% | 0% | 0% | 0% |
| **greedy** | 98% |  | 33% | 3% | 0% | 0% | 3% | 0% |
| **L0** | 95% | 68% |  | 8% | 3% | 15% | 3% | 1% |
| **L1** | 100% | 98% | 93% |  | 50% | 29% | 29% | 15% |
| **L2** | 100% | 100% | 98% | 50% |  | 45% | 31% | 16% |
| **L3** | 100% | 100% | 85% | 71% | 55% |  | 29% | 24% |
| **L4** | 100% | 98% | 98% | 71% | 69% | 71% |  | 49% |
| **L5** | 100% | 100% | 99% | 85% | 84% | 76% | 51% |  |

| Player | Rating | Score | Mistakes per graded move | Graded | Missed win in one | Allowed win in one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| random | 0 | 1% | 15% | 33% | 16 | 217 |
| greedy | 396 | 19% | 9% | 48% | 0 | 79 |
| L0 | 520 | 27% | 11% | 47% | 32 | 112 |
| L1 | 892 | 59% | 4% | 60% | 0 | 0 |
| L2 | 929 | 63% | 4% | 62% | 0 | 17 |
| L3 | 961 | 66% | 6% | 61% | 0 | 27 |
| L4 | 1088 | 79% | 6% | 62% | 0 | 29 |
| L5 | 1150 | 85% | 6% | 63% | 0 | 30 |

1120 games, 2 threads, 2802 s.
