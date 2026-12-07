# Skill ladder: baseline

The AI as of master at 57479e3 (December 2026), before the AI overhaul. Recorded with:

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
