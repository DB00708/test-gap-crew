# Task 3b: fix the Omega durable calls in the night runner

Task 3 added `crew/src/night.ts`, but `npm run build` in `crew/` fails with type errors, so CI fails.
The tests passed only because TypeScript still wrote the JavaScript. The calls to `runOmegaDurableTaskEpoch`
do not match Omega 1.4.2, so at run time Omega does not run our steps the way the design needs.

Read `crew/node_modules/@future-agi/omega-core/dist/durable-task.d.ts` before you change anything.
Use only names that exist in that file.

Known mistakes (check for more):
- The input field is `journal`, not `journalStore`. There is no `context` field.
- A step definition uses `stepId`, `stepKind` and `handler`, not `id`, `kind` and `run`.
- A handler gets an `OmegaDurableTaskStepHandlerContext` and returns an `OmegaDurableTaskStepHandlerOutput`;
  read both interfaces and return the step's result in the shape they need (JSON values only).
- The receipt has no `results`. Read a step's result from `receipt.steps` (`stepId`, `status`, `result`, `error`).
  Handle a failed step: log it and move the key to the right state from the design, never crash the night.
- Use `planOmegaDurableTaskRecovery` (or the journal) so that a restart replays succeeded steps from the journal
  instead of running Tirion again. Re-running the same `epochId` must replay, not repeat.

Steps:
1. Fix `crew/src/night.ts` (and any other file with the same mistakes).
2. `crew/tsconfig.json` now has `noEmitOnError: true`. `npm run build` in `crew/` must pass with no errors.
3. Add a test that runs a real `runOmegaDurableTaskEpoch` with a `FileOmegaDurableTaskJournalStore` in a temp folder
   (no mocks of Omega), runs one key, then runs the same night again and proves that the Writer was called once only.
4. Make sure the pull-the-plug test still passes and still uses the real Omega journal.
5. Keep coverage of `crew/src` at 80% or more, and raise `crew/src/verifier.ts` above 75%.

Rules: do not change `src/` or `tests/`. Do not call the real Tirion or any model from a test. Never add a secret.
Run the colord tests and the crew tests before you finish.

Final answer: what was wrong, what you changed, the build output, the test results with coverage, and anything you could not do.
