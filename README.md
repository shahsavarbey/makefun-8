# Nonogram Solver — Propagation + Search

Entry for the make.fun bounty "Build the best nonogram solver":
https://make.fun/bounty/nonogram-solver-01-run-20261202

[![Bounty](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![Rank](https://make.fun/badge/nonogram-solver-01-run-20261202/shahsavarbey/makefun-8/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![Reward](https://make.fun/badge/nonogram-solver-01-run-20261202/shahsavarbey/makefun-8/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)

main.ts (Node 22, no dependencies) solves a set of 10 nonograms in one run: it reads /input/<id>/puzzle.txt and writes /output/<id>/solution.txt. It combines exact DP line deduction with queue propagation and a deterministic depth-first search (fixed node budgets, no clock reads), so repeated runs are byte-identical.
