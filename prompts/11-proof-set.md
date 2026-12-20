# Task 11: Proof set (PRD rule R10)

The PRD says: "Proof set: 3 to 5 real past bug fixes undone in a scratch copy, scored each morning." The report section is "Proof set: how many of the 3 to 5 undone real bug fixes the night's tests now catch." Today `crew/src/reporter.ts` always writes `proofSet: { enabled: false, ... }`. Build the real thing.

## Input

`proof-set/bugs.json` already exists. Do not change it. Shape:

```json
{ "description": "...", "bugs": [ { "id": "...", "changelog": "...", "file": "src/...", "find": "...", "replace": "..." } ] }
```

Each bug undoes one real fix from colord's CHANGELOG. Applying a bug means replacing the exact text `find` with `replace` in `file`. `find` must occur exactly once; if not, that bug's result is `error`.

## Build

1. `crew/src/proofset.ts` exporting:
   - `interface ProofSetBugResult { id: string; changelog: string; file: string; caughtByCrew: boolean; caughtByOriginal: boolean; status: "caught" | "missed" | "error"; failingCrewTests: number; error?: string }`
   - `interface ProofSetResult { enabled: true; ref: string; generatedAt: string; baselineCrewPassed: boolean; caughtCount: number; totalCount: number; caughtByOriginalCount: number; details: ProofSetBugResult[] }`
   - `async function runProofSet(options: { repoRoot: string; bugsFile?: string; ref?: string; runJest?: JestRunner; workDir?: string }): Promise<ProofSetResult>`
2. How `runProofSet` works:
   - Make a scratch copy of the repo at `ref` (default `HEAD`) with `git worktree add --detach <tmp> <ref>` under `workDir` (default `os.tmpdir()`). Symlink `<repoRoot>/node_modules` into it. Remove the worktree at the end, also on error (`git worktree remove --force`).
   - Baseline: run the crew tests (`tests/crew`) on the unmodified copy. If any fail, set `baselineCrewPassed: false`, mark every bug `error` with the reason, and score nothing.
   - For each bug, in order: apply it, run `tests/crew` and record `caughtByCrew` (true when at least one test fails) and `failingCrewTests`; run the other tests (`tests` with `--testPathIgnorePatterns tests/crew`) and record `caughtByOriginal`; then restore the file exactly. `status` is `caught` when `caughtByCrew`, else `missed`.
   - `caughtCount` counts `caught`. `totalCount` counts all bugs. Numbers come from test results only, never from a model.
   - The default `JestRunner` runs `npx jest <paths> --coverage=false --json --outputFile=<tmpfile>` in the scratch copy with a 10 minute timeout and reads `numFailedTests` and `numTotalTests` from the JSON. A timeout or a missing JSON file is an `error` for that bug, not `caught`.
3. CLI `crew/src/proofset-cli.ts`: runs `runProofSet` on `process.cwd()` (ref from `PROOF_SET_REF`, default `HEAD`), writes the result to `PROOF_SET_OUT` (default `proof-set-result.json`), prints one line per bug and a final line `Proof set: caught X of Y`, and exits 0 even when bugs are missed. Exit 1 only when the run itself fails.
4. Reporter: add an optional `proofSetResult?: ProofSetResult` (or a path in `CREW_PROOF_SET_RESULT`) to `ReporterOptions`. When present, section 8 uses it (`enabled: true`, counts, details); the HTML shows a small table: bug id, changelog line, caught by crew tests, caught by original tests. When absent, keep today's disabled output. Keep `SectionProofSet` backward compatible.
5. Night: in `crew/src/night.ts`, before the reporter step of the last segment, when `proof-set/bugs.json` exists and `CREW_PROOF_SET` is not `"0"`, run `git fetch origin main` and `runProofSet` with `ref: "origin/main"` (so the tests merged during the night count), as its own durable Omega step (`proof-set-<segmentIndex>`), and pass the result to the reporter. A failure of this step must not fail the night: log it, and the reporter shows the proof set as disabled with the error.
6. Tests in `crew/test/proofset.test.ts` with a fake `JestRunner` (no real jest, no model):
   - a bug whose crew run fails is `caught`; one that passes is `missed`;
   - a `find` that occurs 0 or 2 times gives `error`;
   - baseline failure marks every bug `error` and `caughtCount` 0;
   - the file is restored byte for byte after each bug;
   - the reporter shows `enabled: true` and the right counts when given a result.

## Rules

- Do not change `.github/workflows/`, `proof-set/bugs.json`, `src/` or `tests/` outside `crew/`.
- Do not delete, skip or weaken existing tests.
- Run `cd crew && npm run build && npm test`. All tests must pass.
- Add a short "Proof set" section to `crew/README.md`: what it measures and how to run `node crew/dist/src/proofset-cli.js`.
- End with a short list of changed files.
