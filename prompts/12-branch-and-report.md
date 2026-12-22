# Task 12: Unique PR branch per segment, and a morning report judges can read

Two problems from the official night (2026-12-18-official, log on branch `night-logs/2026-12-18-official-9`).

## Problem 1: second segment's PR for a file was rejected

Segment 1 merged a PR for `src/colorModels/hslString.ts` from branch `night/2026-12-18-official/src-colorModels-hslString-ts`. In segment 2 the Gatekeeper used the same branch name for 22 new accepted tests of the same file. `git push -u origin <branch>` was rejected as non-fast-forward, so all 22 keys ended `pr_blocked` with reason `gatekeeper_error`, and 20 accepted tests never reached main.

Fix in `crew/src/gatekeeper.ts`:

- Make the branch name unique for the set of keys in that PR: `night/<nightId>/<fileSlug>-<hash>`, where `<hash>` is the first 8 hex characters of the SHA-256 of the sorted keys joined by `\n`. The same keys always give the same branch (a resumed segment reuses its own branch); a later segment with new keys gets a new branch.
- Apply the same rule to the possible-bugs branch.
- Add tests in `crew/test/gatekeeper.test.ts`: two calls for the same file with different keys produce different branch names; the same keys produce the same name; the name keeps the `night/<nightId>/<fileSlug>-` prefix.

## Problem 2: the "Before and After per File" table says nothing

It shows line coverage, which is 100% before and after for every file, so a reader learns nothing. Replace it with numbers from the store that show the work:

- For each file: **surviving mutants worked on** (keys in the store for that file), **killed** (accepted, merged, in_pr or pr_blocked with an accepted test), **merged to main** (state `merged`), **needs you**, and **not merged** (killed but not merged, for example `pr_blocked`).
- Sort files by surviving mutants worked on, largest first. Add a total row.
- Keep `coverageBefore` and `coverageAfter` in the JSON for backward compatibility, but drop the two coverage columns from the HTML.
- Headline: keep the current sentence, then add a second sentence from the same numbers: `<merged> tests merged to main; <notMerged> killed but not merged.` Omit that sentence's second half when `notMerged` is 0. Numbers come from the store only, never from a model.
- In the HTML, show the headline numbers large at the top (killed of total, merged, needs you, cost, unattended hours) before the sections.
- Update `crew/test/reporter.test.ts` for the new columns, the total row and the headline sentence. Keep every existing assertion that still applies.

## Problem 3: regenerate a report from a saved night

Add `crew/src/report-cli.ts`: `node crew/dist/src/report-cli.js <dir> <nightId> <outDir>` reads `log.jsonl`, `store.json` and `pr-records.json` from `<dir>`, builds the report with the existing reporter code (no webhook, no model, no network), and writes `report.json` and `report.html` to `<outDir>`. `<outDir>` must be inside the current directory; refuse anything else. Add a test with a small fixture.

## Rules

- Do not change `.github/workflows/`, `src/`, `tests/` outside `crew/`, or `proof-set/`.
- Do not delete, skip or weaken existing tests.
- Run `cd crew && npm run build && npm test`. All tests must pass.
- End with a short list of changed files.
