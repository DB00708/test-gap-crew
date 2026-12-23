# How Tirion built the crew

Tirion was the main coding tool. It wrote the crew's code in headless build runs, and it writes every test the crew adds to colord during a night.

Claude Code worked beside it as the planner and reviewer. Commits that carry a "Co-Authored-By: Claude" line come from that work. This page says which part each one did.

## Who did what

| Part | Tirion | Claude Code |
| --- | --- | --- |
| Crew code in `crew/src/` (Scout, Writer, Verifier, Gatekeeper, Reporter, night runner, proof set) | Wrote it, one prompt per step, in the build runs below | Wrote the prompts in `prompts/`, reviewed each diff, and made small fixes after review (listed below) |
| Crew unit tests in `crew/test/` | Wrote them with each feature | Added tests for the fixes it made |
| Tests added to colord in `tests/crew/` (101 files on main) | Wrote every one, as the Writer agent during nights | None |
| SonarQube pass | Read the gate, issues, hotspots and measures through the SonarQube MCP Server and fixed 3 issues (run 23, `docs/sonar-pass.md`) | Opened the network for build runs so the MCP tools could reach SonarQube Cloud |
| GitHub Actions workflows, `proof-set/bugs.json` | None | Wrote them |
| README, demo script, submission notes | First drafts (runs 24 and 25) | Corrected paths, branch names and numbers |
| Dashboard at `docs/index.html` | First version and its data builder (run 29) | Redesigned the page on 23 Dec (layout, colors, per-file before and after chart) and added per-file scores to `mutation-score.json` |

## Build runs

Each run is a `tirion.yml` workflow run on GitHub Actions. Its output is on branch `tirion/<run>-<prompt>` and its record, with the model cost, is in `.tirion/run-<n>.json`.

| Run | Prompt | What it built | Cost |
| --- | --- | --- | --- |
| 3 | 01-scaffold | Crew package, config, store and run log | $0.58 |
| 5 | 02-omega-writer | Writer agent calling Tirion headless as an Omega durable step | $1.05 |
| 6 | 03-scout-verifier-loop | Scout (Stryker survivors) and Verifier (5 reruns plus Stryker) | $1.65 |
| 7 | 03b-fix-omega-calls | Omega call fixes | $1.96 |
| 8, 9 | 03c-fix-failing-tests | Test fixes | $1.02 (run 9) |
| 10 | 04-gatekeeper-reporter | Gatekeeper (one PR per file, merge on green) and Reporter | $3.58 |
| 11 | 04b-wire-night | Night runner wiring all five agents | $1.34 |
| 12 | 05-night-in-actions | Night on GitHub Actions | $0.94 |
| 13 | 05b-fix-first-night | Fixes from the first real night | $1.62 |
| 14 | 06-chained-night | Chained segments that resume from the Omega journal | $1.83 |
| 15 | 06b-wait-for-green-checks | Gatekeeper waits for every check before a merge | $2.39 |
| 16 | 06c-scout-targets-and-failed-resume | Scout targets and resume after a failed step | $1.29 |
| 17 | 07-edge-cases | PRD edge cases and report self-check rules | $3.15 |
| 18 to 22 | 08-sonar-pass | Failed or thrown-away attempts: a rate limit, then the MCP network was closed; run 20's output invented issues and was discarded | $1.68 |
| 23 | 08-sonar-pass | SonarQube MCP pass, 3 issues fixed | $0.22 |
| 24 | 09-readme | README that works from a fresh clone | $0.11 |
| 25 | 10-demo-and-submission | Demo script and submission notes, first draft | $0.10 |
| 26 | 11-proof-set | Proof set: 5 real past bugs scored each night | $1.24 |
| 27 | 12-branch-and-report | Unique PR branch per segment; report shows survivors per file | $0.51 |
| 28 | 13-sonar-pr43 | Read PR 43's SonarQube findings through the MCP Server and fixed the last one | $0.26 |
| 29 | 14-dashboard | The dashboard page and its data builder | $0.91 |
| 30 | 15-live-view | Live view of a night in the Actions log | $0.68 |

Build runs cost about $30 in all. Nights, where Tirion writes the tests, cost about $17 more.

## Fixes Claude Code made after review

- Night runner: a key counts as "model unavailable" only when no other outcome was seen.
- Reporter: Rule 2 fails only when a key's try starts again after it finished.
- Proof set: a jest suite that fails to load counts as a failure; the reporter no longer reads a path built from outside input; git is called by absolute path.
- Report CLI: it read no log because an empty night id fell back to today's date.
- Live view: a test in a brand-new file was not printed, because the code expected a git diff.
- A flaky pull-the-plug unit test that waited too little on a busy runner.
