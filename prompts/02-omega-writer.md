# Task 2: the Omega worker and the Writer's Tirion call

Read `docs/design.md` first, especially "Writer", "Contracts > Tirion call (Writer)", "Reliability" and "Build plan".
Then read the crew code that task 1 added in `crew/`.

Do not change any file in `src/` or `tests/` (that is the colord copy).

## Goal

The crew can hand one queue item to the Writer through Omega, the Writer calls Tirion headless,
and the result is saved in the checkpoint store and the run log, so that a killed process resumes
without calling Tirion again for a key that is already done.

## Steps

1. Make a plan first and write it at the top of your final answer.

2. Clean up the crew package from task 1:
   - Install the crew's dependencies with npm in `crew/` and commit `crew/package-lock.json`.
   - Pin `@future-agi/omega-core`, `@future-agi/omega-sdk` and `@future-agi/omega-memory` to `^1.4.2`. Never use the `@omega` scope.
   - Use `@types/node` 22 from `crew/node_modules` and delete `crew/src/node-test.d.ts`.
   - Remove devDependencies that the crew does not use (task 1 listed Vitest but the tests use `node --test`).
   - Make `npm run build` in `crew/` use the crew's own TypeScript, not `../node_modules/typescript-5`.
   - Update `.github/workflows/ci.yml` so the test job runs `npm ci` in `crew/` before it builds and tests the crew.

3. Read the Omega type declarations in `crew/node_modules/@future-agi/omega-core/dist/` before you use them.
   In particular read `subagents.d.ts` (`CommandSubagentRunner`, `createShellSubagentProfile`)
   and the durable task files (`durable-task.d.ts`, `durable-task-journal-store.d.ts`).
   Use only APIs that exist in these files.

4. Add `crew/src/writer.ts`:
   - Input: one queue item from the "Queue item (Scout to Writer)" contract.
   - It builds the Tirion prompt from the design and runs Tirion through Omega's `CommandSubagentRunner` with:
     `--prompt`, `--format result-json`, `--prompt-permission-mode fail-on-ask`, `--timeout` from `TIRION_TIMEOUT_S`.
   - The Tirion command comes from the env `CREW_TIRION_BIN` (default `tirion`), so tests can use a fake.
   - It parses the result JSON (`outcome.status`, `exit_code`, `exit_classification`, `final_text`, `session_id`,
     `usage.turn.estimated_usd_micros`) and returns a typed result. Exit code 75 means "rerun", 130 and 143 mean "timed out".
   - It never puts a secret in the prompt, the log or an error message.

5. Add `crew/src/worker.ts`: an Omega durable worker that takes queue items, calls the Writer for each key
   that is not done in the checkpoint store, and saves each step to the store and the run log before the next step starts.
   Keep the step names from the design's mutant state machine.

6. Add `crew/test/fixtures/fake-tirion.mjs`: a fake Tirion that prints a result JSON like the real one
   and can be told (by env) to succeed, fail, exit 75, or hang until killed.

7. Tests in `crew/test/` with the fake Tirion:
   - The Writer parses success, failure, exit 75 and timeout.
   - The worker processes 3 items, and a second worker started on the same store skips the finished keys.
   - Kill test: start the worker in a child process, kill it with SIGKILL during the second item,
     restart it, and check that the first key is not sent to Tirion again and every key ends done.

8. Add `npm run spike` in `crew/`: it runs the worker on one fixture queue item against the real `tirion` binary.
   Do not run it in CI. Document it in `README.md`.

## Rules

- Keep the code small and clear. Do not build the Scout, Verifier, Gatekeeper or Reporter yet.
- Keep coverage of `crew/src` at 80% or more.
- Fix every SonarQube issue that you can see in your own new code.
- Run the colord tests and the crew tests before you finish, and report the results.
- Do not call the real Tirion or any model from a test.
- Never add a secret, token or key to any file.

## Final answer

Give: your plan, the files you added or changed, the test results with coverage numbers, which Omega APIs you used, and anything you could not do.
