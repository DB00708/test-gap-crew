# Submission Notes: test-gap-crew

## Project Name and Pitch

- **Project Name**: test-gap-crew
- **One-Line Pitch**: An autonomous AI agent crew that finds untested code gaps in TypeScript libraries using Stryker mutation testing and writes verified unit tests overnight with durable step execution and SonarQube quality gate enforcement.

---

## Links and Log Locations

- **Repository Link**: https://github.com/DB00708/test-gap-crew
- **SonarQube Link**: https://sonarcloud.io/project/overview?id=DB00708_test-gap-crew (Quality gate on `main` is checked on every PR by the `SonarCloud Code Analysis` check)
- **Run Log Locations**:
  - **Proof night (`2026-12-18-proof`)**: Branch `night-logs/2026-12-18-proof-7` (`night-logs/2026-12-18-proof/omega-journal.json`, `night-logs/2026-12-18-proof/report.html`, `night-logs/2026-12-18-proof/report.json`). 4 of 4 surviving mutants killed, crew PRs 19 and 20 merged, self-check passed, $0.38 cost.
  - **Pull-the-plug night (`2026-12-18-plug`)**: Branch `night-logs/2026-12-18-plug-8` (`night-logs/2026-12-18-plug/omega-journal.json`, `night-logs/2026-12-18-plug/report.html`, `night-logs/2026-12-18-plug/report.json`). `kill -9` at 2026-12-18T04:49:58Z after 6 verdicts; restart logged `resumed` with `skippedFinal: 6`; Rule 2 passed (no key repeated); 24 of 24 killed; crew PRs 25, 26 and 27; $1.65 cost.
  - **Official night (`2026-12-18-official`)**: Branch `night-logs/2026-12-18-official-9` (`night-logs/2026-12-18-official/omega-journal.json`, `night-logs/2026-12-18-official/report.html`, `night-logs/2026-12-18-official/report.json`). Started 2026-12-18 around 06:11 UTC, 2 chained segments of 200 minutes, $20 cap. Ran 7.07 hours unattended (06:11 to 13:15 UTC) across 2 chained segments, with 1 resume that skipped 55 finished steps. Killed 94 of 95 surviving mutants; the 1 left is a timeout that may be an equivalent mutant. Self-check passed on all 4 rules. Crew PRs 30 to 37 merged (8 files). Total cost $6.96.
  - **Proof set night (`2026-12-20-proofset`)**: Branch `night-logs/2026-12-20-proofset-10` (`night-logs/2026-12-20-proofset/report.json`). The proof set undoes 5 real past fixes from colord's CHANGELOG, one at a time, in a scratch copy of `main`. The crew's tests catch 2 of 5; the original tests catch all 5, which shows each bug is real. The night also killed 4 of 5 mutants, merged crew PRs 40 and 41, passed self-check, and cost $1.56.

---

## How Tirion Was Used

- **Crew Codebase Generation**: Tirion wrote the crew codebase from system prompts located in `prompts/`. Each run result was saved to `.tirion/run-N.json` and `.tirion/run-N-stderr.log`.
- **Nighttime Test Authoring (Writer Agent)**: Tirion acts as the Writer agent during night runs, executing headlessly to write targeted unit tests for surviving mutants.
- **SonarQube Inspection**: Tirion read SonarQube issues and component measures through the SonarQube MCP Server in run 23 (`docs/sonar-pass.md`).

---

## How Omega Was Used

- **Durable Step Execution**: Omega (`@future-agi/omega-*`) runs each agent step as a durable step logged in `omega-journal.json`.
- **Crash Recovery & Resume**: Resumed after a `kill -9` at 2026-12-18T04:49:58Z during pull-the-plug night, logging `resumed` with `skippedFinal: 6` and satisfying Rule 2 (no key repeated).
- **Chained Segments**: Manages continuous overnight runs via chained execution segments (2 chained segments of 200 minutes in official night) under cost limits.

---

## How Tirion and Omega Work Together

- **Durable Orchestration + Headless Intelligence**: Omega manages step lifecycle, journal state, deduplication, and crash recovery. Tirion supplies LLM reasoning as the headless Writer agent called within Omega steps.
- **Hybrid Agent Pipeline**: Deterministic steps (Scout mutation scanning, Verifier 5-rerun testing, Gatekeeper PR merges) run as durable Omega steps around Tirion's test authoring step.
- **Automated Gatekeeper**: Accepted tests are committed into PRs and merged automatically when the `SonarCloud Code Analysis` quality gate passes.

---

## What Does Not Work Yet or Was Left Out

- **Red Check Resolution**: One crew PR (26) was held by a red check caused by a slow unit test, requiring PR 28 to fix the issue and trigger a green re-run before merging.
- **One mutant left**: on the official night, 1 of 95 mutants in `src/colorModels/hslString.ts` timed out instead of being killed, and the report marks it as needing a person.
- **Proof set gap**: the crew's tests catch 2 of the 5 undone real bugs. The 3 they miss are rounding of exact halves in CMYK and a hue of 360. The crew writes tests only for surviving mutants, and none of its tests so far checks these cases.
- **Scope Limits**: Current agent focus is restricted to unit test mutation coverage for `colord`; integration test setups across external databases or services were left out.
