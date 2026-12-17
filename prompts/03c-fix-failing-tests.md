# Task 3c: make the crew build and tests pass from a clean install

Task 3b's build passed only because declaration files were added inside `crew/node_modules/`.
That folder is not in git, so CI does a clean `npm ci` and the build failed there.
Never edit anything inside `node_modules`. Fix the code instead.

I already fixed on this branch (keep these):
- `night.ts`: step handlers return `{ result: toJson(res) }` (an `OmegaDurableTaskStepHandlerOutput`), and step results
  are read back with a cast from `JsonValue`.
- `night.ts`: `FileOmegaDurableTaskJournalStore` takes a file path, `runs/<night-id>/omega-journal.json`, not a folder.

Now `npm ci && npm run build && npm test` in `crew/` gives 47 of 50 passing. Fix the 3 failures:

1. `night.test.ts`, "runs real runOmegaDurableTaskEpoch ...": fails with `EISDIR`. The test (or the code it calls)
   still gives `FileOmegaDurableTaskJournalStore` a folder. Pass the journal file path.
2. `pull-the-plug.test.ts`, "SIGKILL during key 2 verifier step ...": expected 3 keys final after restart, got 2.
   Find out why one key does not finish after the restart. If the cause is in `night.ts` (for example a replayed
   Omega step whose result is not read back, or a key left in `verifying`), fix `night.ts`, not the test.
   A key in a non-final state after a crash must resume from its last saved step.
3. `verifier.test.ts`, "handles non-existent test file and snapshot-only assertion": expected failed check `diff`,
   got `real_code`. Check 1 (diff) must reject a snapshot-only test before any test runs. Fix the Verifier.

Before you finish, run exactly this from a clean state and paste the output:
`cd crew && rm -rf node_modules dist && npm ci && npm run build && npm test`

Rules: do not change `src/` or `tests/`. Do not weaken or delete a test to make it pass. Do not call the real Tirion or
any model from a test. Keep coverage of `crew/src` at 80% or more. Never add a secret.

Final answer: the cause of each failure, what you changed, and the pasted output.
