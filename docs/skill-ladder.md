# Skill ladder

`scripts/skill-ladder.mjs` measures the difficulty curve: every level plays every other, plus three reference bots: random; "greedy" (takes wins, blocks immediate losses, otherwise random; a stand-in for a novice who watches for fours but plans nothing); and "builder" (the same, but otherwise extends its longest line; a beginner with one plan, added after the bottom-row plan below beat levels 0 and 1). The header of the script explains the ratings and the mistake columns. Mistake rates aren't comparable across players on their own: stronger players reach longer, closer games, with more positions where a move can go wrong.

## Current levels

After the level 2 bridge (December 2026, branch `feat/level-2-bridge`): a quarter of level 2's turns are hasty, played as level 1 plays, and level 3 chooses a little more loosely (softmax temperature 10, was 6). Recorded with:

```
node scripts/skill-ladder.mjs --games 60 --seed 1
```

With 60 games per pairing, a pairing score has a sampling error of roughly ±13 percentage points (95%).

AI: src/ai/levels.ts · 60 games per pairing · seed 1 · grading up to 300000 nodes per position

Score of the row player against the column player (a draw counts half):

| | random | greedy | builder | L0 | L1 | L2 | L3 | L4 | L5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **random** |  | 2% | 0% | 7% | 0% | 0% | 0% | 0% | 0% |
| **greedy** | 98% |  | 13% | 52% | 22% | 8% | 0% | 0% | 0% |
| **builder** | 100% | 87% |  | 92% | 38% | 24% | 8% | 2% | 0% |
| **L0** | 93% | 48% | 8% |  | 20% | 7% | 0% | 0% | 0% |
| **L1** | 100% | 78% | 62% | 80% |  | 35% | 28% | 1% | 0% |
| **L2** | 100% | 92% | 76% | 93% | 65% |  | 25% | 4% | 0% |
| **L3** | 100% | 100% | 92% | 100% | 73% | 75% |  | 21% | 3% |
| **L4** | 100% | 100% | 98% | 100% | 99% | 96% | 79% |  | 18% |
| **L5** | 100% | 100% | 100% | 100% | 100% | 100% | 98% | 82% |  |

| Player | Rating | Score | Mistakes per graded move | Graded | Missed win in one | Allowed win in one | Slips per game |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| random | 0 | 1% | 18% | 32% | 33 | 379 | 0.86 |
| L0 | 469 | 22% | 16% | 43% | 69 | 319 | 0.81 |
| greedy | 500 | 24% | 9% | 48% | 0 | 126 | 0.26 |
| builder | 749 | 44% | 7% | 52% | 0 | 120 | 0.25 |
| L1 | 797 | 48% | 10% | 54% | 35 | 197 | 0.48 |
| L2 | 904 | 57% | 8% | 58% | 13 | 59 | 0.15 |
| L3 | 1081 | 70% | 5% | 60% | 0 | 0 | 0.00 |
| L4 | 1353 | 86% | 3% | 59% | 0 | 0 | 0.00 |
| L5 | 1607 | 97% | 0% | 60% | 0 | 0 | 0.00 |

2160 games, 2 threads, 1051 s.

"Slips per game" (missed wins in one plus moves that hand the opponent a win in one) is the closest measure here to how a level feels. It now falls in steps instead of a cliff: 0.81 at level 0, 0.48 at level 1, 0.15 at level 2, and none from level 3 up. Before the bridge level 2 had none, so the drop from level 1 to level 2 was the whole way at once.

Each level scores 65-82% against the one below it: 80% (level 1 against 0), then 65%, 75%, 79% and 82%. The bottom-row plan from the novice fix now beats level 2 in 1.6% of 1,000 simulated games (0% before), still never from level 3 up.

## Level 2 bridge against the previous version

Each level against the same level before the bridge (`master` at 2cd442e), 60 games each:

```
git worktree add /tmp/c4-prev 2cd442e
node scripts/skill-ladder.mjs --games 60 --seed 1 --baseline /tmp/c4-prev/src/ai/levels.ts --vs-baseline
```

AI: src/ai/levels.ts · 60 games per pairing · seed 1 · grading up to 300000 nodes per position

| Level | New score against old | New wins | Draws | Old wins | New: mistakes per graded move | Old: mistakes per graded move | New: slips per game | Old: slips per game |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 47% | 28 | 0 | 32 | 19% | 18% | 1.08 | 0.95 |
| 1 | 52% | 30 | 2 | 28 | 11% | 12% | 0.60 | 0.50 |
| 2 | 48% | 27 | 3 | 30 | 9% | 9% | 0.20 | 0.00 |
| 3 | 28% | 12 | 10 | 38 | 6% | 5% | 0.00 | 0.00 |
| 4 | 55% | 25 | 16 | 19 | 5% | 5% | 0.00 | 0.00 |
| 5 | 48% | 10 | 38 | 12 | 2% | 2% | 0.00 | 0.00 |

360 games, 2 threads, 394 s.

Level 2 now slips (0.20 per game against 0.00) but scores about the same as before against its old self (27 wins to 30). Level 3 is weaker, as intended (12 to 38), to keep the step up from level 2 even. Levels 0, 1, 4 and 5 are unchanged within the sampling error.

## After the novice fix

After the novice fix (December 2026, branch `fix/novice-open-three`): levels 0 and 1 notice a move that would give their opponent two threats at once, and keep half an eye on their opponent's lines; the search sees a double threat a move earlier. Recorded with:

```
node scripts/skill-ladder.mjs --games 60 --seed 1
```

With 60 games per pairing, a pairing score has a sampling error of roughly ±13 percentage points (95%).

AI: src/ai/levels.ts · 60 games per pairing · seed 1 · grading up to 300000 nodes per position

Score of the row player against the column player (a draw counts half):

| | random | greedy | builder | L0 | L1 | L2 | L3 | L4 | L5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **random** |  | 2% | 0% | 7% | 0% | 0% | 0% | 0% | 0% |
| **greedy** | 98% |  | 13% | 52% | 22% | 1% | 0% | 0% | 0% |
| **builder** | 100% | 87% |  | 92% | 38% | 17% | 8% | 2% | 0% |
| **L0** | 93% | 48% | 8% |  | 20% | 9% | 0% | 0% | 0% |
| **L1** | 100% | 78% | 62% | 80% |  | 28% | 18% | 1% | 0% |
| **L2** | 100% | 99% | 83% | 91% | 72% |  | 14% | 10% | 2% |
| **L3** | 100% | 100% | 92% | 100% | 82% | 86% |  | 24% | 5% |
| **L4** | 100% | 100% | 98% | 100% | 99% | 90% | 76% |  | 18% |
| **L5** | 100% | 100% | 100% | 100% | 100% | 98% | 95% | 82% |  |

| Player | Rating | Score | Mistakes per graded move | Graded | Missed win in one | Allowed win in one |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| random | 0 | 1% | 17% | 31% | 29 | 387 |
| L0 | 476 | 22% | 15% | 44% | 72 | 315 |
| greedy | 488 | 23% | 9% | 48% | 0 | 126 |
| builder | 748 | 43% | 7% | 53% | 0 | 128 |
| L1 | 785 | 46% | 11% | 54% | 34 | 204 |
| L2 | 949 | 59% | 6% | 58% | 0 | 0 |
| L3 | 1155 | 74% | 4% | 60% | 0 | 0 |
| L4 | 1347 | 85% | 3% | 60% | 0 | 0 |
| L5 | 1595 | 97% | 0% | 61% | 0 | 0 |

2160 games, 2 threads, 971 s.

Each level scores 72-86% against the one below it: 80% (level 1 against 0), then 72%, 86%, 76% and 82%. Level 0 scores 48% against the greedy bot and 8% against the builder; level 1 scores 62% against the builder. Level 5 scores 95-100% against levels 0-3 and 82% against level 4.

The plan that prompted the fix (centre, then along the bottom row, finishing at either end) is pinned in `tests/unit/novice-plan.test.mjs`. In 1,000 simulated games each it now wins in four moves 36% of the time against level 0 (69% before), 8.5% against level 1 (88% before) and never from level 2 up (9% against level 2 before).

## Novice fix against the previous version

Each level against the same level before the fix (`master` at 347bac8), 60 games each:

```
git worktree add /tmp/c4-prev 347bac8
node scripts/skill-ladder.mjs --games 60 --seed 1 --baseline /tmp/c4-prev/src/ai/levels.ts --vs-baseline
```

AI: src/ai/levels.ts · 60 games per pairing · seed 1 · grading up to 300000 nodes per position

| Level | New score against old | New wins | Draws | Old wins | New: mistakes per graded move | Old: mistakes per graded move |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 57% | 34 | 0 | 26 | 14% | 14% |
| 1 | 72% | 43 | 0 | 17 | 14% | 14% |
| 2 | 51% | 27 | 7 | 26 | 9% | 9% |
| 3 | 46% | 24 | 7 | 29 | 5% | 5% |
| 4 | 53% | 23 | 17 | 20 | 4% | 5% |
| 5 | 51% | 13 | 35 | 12 | 2% | 2% |

360 games, 2 threads, 236 s.

Level 1 is clearly stronger (43 wins to 17), level 0 a little (34 to 26, within the sampling error), and levels 2-5 unchanged within the sampling error.

## First version of the new levels

The rebuilt levels as first merged (branch `feat/ai-levels`), before the novice fix.

Recorded with:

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

## First version against the AI before the overhaul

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
