# Task 6c: Sonar-picked files must be colord files, and a failed Scout must not break the next segment

Night `2026-12-17-big1` ran with no `files` input, so the Scout asked Sonar for files with uncovered lines.
Three things went wrong.

Read all of `crew/`, `stryker.config.json` and `.github/workflows/night.yml` first.

Do not change `src/` or `tests/` (the colord copy). Never edit anything inside `node_modules`.
Keep `"build": "tsc"` in `crew/package.json`. Do not change any file in `.github/`.
Do not add type stubs or `.d.ts` files, and do not loosen `tsconfig.json`. `@types/node` is installed by `npm ci`.

## Bug 1: Sonar picks files the colord tests cannot reach

`getSonarUncoveredFiles` in `crew/src/scout.ts` returns every file with uncovered lines.
Sonar's sources include `crew/src`, so the list held crew files. The Scout passed it to Stryker as `--mutate`,
Stryker mutated 11 files, and the dry run said "No tests were found".

Fix:
1. Keep only files that Stryker's own `mutate` patterns in `stryker.config.json` would mutate:
   under `src/`, ending in `.ts`, not `src/index.ts`, not `src/types.ts`. Never a path under `crew/`, `tests/` or `node_modules/`.
   Read the patterns from `stryker.config.json` when it exists; otherwise use those rules.
2. Order the kept files by uncovered lines, most first. Then take at most `CREW_SCOUT_MAX_FILES` files
   (new config value, default 5).
3. Ask Sonar with `ps=500` and read every page (`paging.total`), so files are not missed.
4. If no colord file has uncovered lines, log one `scout` record with reason `sonar_no_gaps`
   and run Stryker on its default `mutate` patterns (pass no `--mutate`). Mutants can survive in fully covered code.

## Bug 2: a crashed Scout looks like a good segment

When Stryker failed, the night runner logged `blocked` and returned. The segment step exited 0,
so the chain went on as if all was well.

Fix:
1. When the Scout step fails, log a `runner` record with reason `scout_failed` and the last 20 lines
   of Stryker's error output (never a token).
2. Write the morning report anyway. It must say the Scout failed, in its honest-failures part.
3. Exit with code 1 after the report is written, so GitHub shows the segment as failed.

## Bug 3: the next segment cannot resume a failed Scout step

Segment 2 crashed with
`Omega durable-task journal transition conflict ...: cannot replace failed with started.`
It tried to run step `scout` of epoch `epoch-scout` again, but the journal already said `failed`.

Fix:
1. Before the Scout epoch, read the journal. If the last Scout epoch has a failed `scout` step, start a new epoch
   with a new id (`epoch-scout-retry-1`, `epoch-scout-retry-2`, ...). Never re-run a failed step inside the same epoch.
2. Allow at most `CREW_SCOUT_MAX_RETRIES` retries for the whole night (new config value, default 1).
   After that, do Bug 2's steps and stop.
3. If the last Scout epoch completed, reuse its result as today (no new Stryker run).

## Tests (no network, fake Stryker and fake fetch)

- Sonar returns `crew/src/night.ts`, `tests/foo.test.ts`, `src/index.ts`, `src/colorModels/hsl.ts` and
  `src/plugins/lab.ts`: only the two colord files are kept, most uncovered lines first.
- Sonar returns 2 pages: files from both pages are seen.
- Sonar returns only crew files: `sonar_no_gaps` is logged and Stryker gets no `--mutate`.
- `CREW_SCOUT_MAX_FILES=1` keeps one file.
- Fake Stryker throws: the night writes a report that names the Scout failure and exits with code 1.
- A journal with a failed `scout` step in `epoch-scout`: the next run uses `epoch-scout-retry-1` and does not throw.
- After the retry limit, the next run does not run Stryker again.

## Done means

`cd crew && npm ci && npm run build && npm test` passes, and the old tests still pass.
Add the two new config values to `crew/README.md`.
