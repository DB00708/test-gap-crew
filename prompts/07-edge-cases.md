# Task 7: keep every accepted test, grade restarts correctly, and cover the PRD's failure cases

Night `2026-12-17-big2` queued 10 mutants. The Verifier accepted all 10, but only 3 reached a PR.
This task fixes that, fixes two report errors, and adds the PRD failure cases that the crew does not handle yet.

Read all of `crew/`, `stryker.config.json` and `docs/design.md` first.

Do not change `src/` or `tests/` (the colord copy), except new files that the crew itself writes under `tests/crew/`.
Never edit anything inside `node_modules`. Keep `"build": "tsc"` in `crew/package.json`.
Do not change any file in `.github/`.
Do not add type stubs or `.d.ts` files, and do not loosen `tsconfig.json`. `@types/node` is installed by `npm ci`.
Do not skip, disable or weaken an existing test.

## Bug 1: accepted tests are deleted before the Gatekeeper commits them

What happened, from the night's `log.jsonl`:
- The Scout gives every mutant of one source file the same test file, `tests/crew/<stem>.test.ts` (`crew/src/scout.ts`).
- Before each try, `rollbackChanges` in `crew/src/verifier.ts` runs `git checkout HEAD -- .` and `git clean -fd tests/crew/`.
  This deletes the test that the Verifier accepted for the previous mutant.
- At the end, the Gatekeeper found no test file on disk for 7 accepted keys and logged `blocked` with reason `no_files_added`.

Fix:
1. Give each mutant its own test file: `tests/crew/<stem>.<mutantId>.test.ts`. Keep the name short and safe for a path.
2. When the Verifier accepts a test, save the full text of the accepted test file in the key's store record
   (new field `acceptedTest: { path, content }`). The store already survives restarts and segments.
3. In the Gatekeeper, before it adds test files to a branch, write each accepted key's `acceptedTest.content`
   to its `acceptedTest.path`, then `git add` it. A test that exists only in the store must still reach the PR.
4. Keep `rollbackChanges` as it is. It must still clean the work tree before each try.
5. A key whose store record has no `acceptedTest` and no file on disk is still `pr_blocked` with `no_files_added`.

## Bug 2: the self-check reports a repeat that did not happen

Rule 2 in `crew/src/reporter.ts` counts a key's `try_started` and its `verdict` as two runs after a resume,
so every key that finished after a restart fails the rule.

Fix it to the PRD's rule: a key fails rule 2 only when the log has two `try_started` records for the same key and the same try,
and the first of them already has a `try_finished`. A second `try_started` with no `try_finished` before it is a correct rerun.
Check the whole log, not only the part after a `resumed` record.

## Bug 3: the headline undercounts kills

The headline counts only merged keys. Count every key with an `accepted` verdict as killed, merged or not.
Keep the rest of the headline as it is. A key accepted but not merged must still show in the report, with its PR state.

## Missing case 4: the model key or its credit is gone

PRD failure table: "exit 1 on 3 keys in a row". When 3 keys in a row end every try with `failed_try`
and the error text points at the key or credit (for example 401, 403, 429, "quota", "API key", "billing", "credit"),
stop writing new tests. Log one `runner` record with reason `model_unavailable`. Let the Verifier and Gatekeeper finish
work already in progress, write the report, and mark the remaining queued keys `skipped_cap`.
The report's honest-failures part must say that the model key or credit stopped the night.
Never put the error text into the log or report without passing it through the existing token redaction.

## Missing case 5: a half-written last log line

`RunLog.readRecords` in `crew/src/runlog.ts` calls `JSON.parse` on every line, so a half-written last line crashes the restart.
Drop a last line that does not parse, log one `runner` record with reason `log_line_dropped`, and continue.
A bad line that is not the last line is real corruption: throw a clear error that names the line number.

## Missing case 6: the same key queued twice

The Scout must not queue a key that is already in the queue or already in the store.
The night runner must ignore a second queue entry for the same key. Add a test.

## Tests to add (fake Tirion, fake Stryker, fake GitHub; no network, no model)

1. Two mutants in the same source file are both accepted; the Gatekeeper's branch gets both test files,
   even though `rollbackChanges` ran between them.
2. A restart after the Verifier accepted a key, with the test file deleted from disk, still commits that test from the store.
3. Rule 2: a correct rerun (second `try_started` after a kill, no `try_finished` before it) passes;
   a real repeat (second `try_started` after a `try_finished`) fails.
4. Headline: 10 accepted, 3 merged gives "Killed 10 of 10".
5. Three keys in a row fail with a 429 error: the night stops writing, the rest are `skipped_cap`, the report says why.
6. A half-written last log line: the restart drops it and resumes. A bad middle line: a clear error.
7. The same key queued twice: processed once.
8. Fault injection from the PRD: kill the run after each of these log events in turn and restart:
   `queued`, `try_started`, `try_finished`, `verdict`, `pr_updated`, `merged`. After each restart, no key has a real repeat
   (rule 2 as fixed above), and every key ends in a final state. Use the same approach as `crew/test/pull-the-plug.test.ts`.
9. The Sonar API returns 500: the Scout logs `sonar_unavailable` and falls back.
10. A PR check stays red: the key is `pr_blocked` and there is no merge.
11. A $1 cost cap: once the logged cost passes $1, the remaining keys are `skipped_cap`.

If a test for 9, 10 or 11 already exists, keep it and do not add a copy.

## Done when

- `cd crew && npm ci && npm run build && npm test` passes, with every new test above.
- `crew/README.md` lists each failure case and what the crew does, in one short line each.
