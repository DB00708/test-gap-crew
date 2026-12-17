# Task 3: Scout, Verifier and the Omega night loop

Read `docs/design.md` first, especially "HLD", "LLD > Mutant state machine", "Scout", "Verifier",
"Contracts", "Reliability" and "Evaluation and acceptance tests".
Then read all the crew code in `crew/` (tasks 1 and 2 added it).

Do not change any file in `src/` or `tests/` (that is the colord copy), except that the Verifier
may add new test files under `tests/` at run time. Never commit such a file in this task.

## Goal

One command runs a whole night for the crew on this repo, through Omega's durable task API:
Scout finds surviving mutants, the Writer asks Tirion for a test, the Verifier proves or rejects it
with no model, and every step is saved before the next one starts, so a killed night resumes at the
first unfinished key.

## Steps

1. Make a plan first and write it at the top of your final answer.

2. Read the Omega declarations before you use them: `crew/node_modules/@future-agi/omega-core/dist/durable-task.d.ts`
   (`runOmegaDurableTaskEpoch`, `OmegaDurableTaskStepDefinition`, `planOmegaDurableTaskRecovery`,
   `planOmegaDurableTaskSchedule`, `runDueOmegaDurableTaskSchedules`) and the journal store file.
   Use only APIs that exist in these files.

3. Add `crew/src/scout.ts` (design: "Scout"):
   - Run Stryker scoped to files (`npx stryker run --incremental --mutate <file>`) from the repo root, using
     the repo's `stryker.config.json`. The command must be injectable so tests can use a fake.
   - Read `reports/mutation/mutation.json` and build queue items that follow the "Queue item" contract exactly,
     including our own stable `mutantId` (first 12 hex of sha256 of file, mutator, start, end, replacement)
     and the key `${mutantId}:${srcHash12}:${testHash12}`.
   - Choose the test file for a source file with a simple rule: `tests/crew/<source-file-stem>.test.ts`.
   - Skip keys already in a final state in the store. Sort by file, then line. Cap at `CREW_MAX_QUEUE` (default 80).
   - SonarQube: if `SONAR_TOKEN` and `SONAR_PROJECT_KEY` are set, read files with uncovered lines from the
     SonarQube Cloud web API and scout only those files. If not set or the call fails, fall back to all files in
     `src/` that Stryker mutates, and log `sonar_unavailable`.

4. Add `crew/src/verifier.ts` (design: "Verifier"), with no model call:
   - Check 1, diff: every changed path matches the test glob `tests/crew/**/*.test.ts`; no `.skip`, `.only`,
     `retry` or snapshot-only assertion; at least one `expect`.
   - Check 2, real code: run only the new test file 5 times with jest; all 5 pass. If it fails the same way all 5 times
     and the failure points into the source file, the result is `possible_bug`.
   - Check 3, mutant: run Stryker scoped to the mutant's lines (`--mutate <file>:<start>-<end>`) and confirm the
     target mutant is Killed.
   - Check 4, coverage: line coverage of the source file is not lower than before.
   - Return a `Verdict` that follows the contract. On reject, restore every path Tirion changed and remove new files,
     so no edit outside `tests/crew/` survives.
   - Each external command must be injectable so unit tests can fake it.

5. Add `crew/src/night.ts`: the night runner on Omega's durable task API.
   - Use `runOmegaDurableTaskEpoch` with a `FileOmegaDurableTaskJournalStore` under `runs/<night-id>/`.
   - Steps: Scout once, then for each key: Writer (try 1), Verifier, and on reject Writer (try 2 with the reason) and
     Verifier again; final states from the state machine. Reuse `writer.ts`, `store.ts` and `runlog.ts`.
   - On start, use Omega's recovery plan and our run log to resume at the first key that is not final.
     A key already final is never sent to Tirion again.
   - Write `night_started`, `resumed` and `night_ended` runner records to the run log.
   - Stop the night on `config_error` and on the cost cap (`skipped_cap` for the rest).
   - Gatekeeper and Reporter are not part of this task. Leave accepted keys in state `accepted`.
   - Add `npm run night` in `crew/` that runs one night on this repo with the real `tirion` binary. Do not run it in CI.

6. Tests in `crew/test/`, with fakes only (no real Tirion, no model):
   - Scout: builds correct queue items and keys from a small fixture `mutation.json`; skips final keys; falls back
     when SonarQube is not set.
   - Verifier: each check passes and fails as the design says, with fake commands; rollback removes Tirion's files.
   - Night: with fake Scout, fake Tirion and fake Verifier, 3 keys end in the right final states; a second run skips them.
   - Pull-the-plug: start a night in a child process, kill it with SIGKILL while key 2 is in the Verifier, restart,
     and check that key 1 is not sent to Tirion again and all keys end final.
   - One slow end-to-end test, skipped unless `CREW_E2E=1`: a fake Tirion that writes a real jest test into
     `tests/crew/` which kills one real colord mutant, then the real Verifier accepts it.

7. Update `crew/README.md` with the night command, the env variables and the order of the steps.

## Rules

- Keep the code small and clear. Prefer plain functions with injected commands over classes where you can.
- Keep coverage of `crew/src` at 80% or more, and keep all existing crew tests passing.
- Fix every SonarQube issue that you can see in your own new code.
- Run the colord tests and the crew tests before you finish, and report the results.
- Do not call the real Tirion or any model from a test.
- Never add a secret, token or key to any file.
- Do not commit anything under `runs/`, `reports/` or `tests/crew/`. Add `runs/` to `.gitignore`; do not ignore `tests/crew/`, because the Gatekeeper commits accepted tests there later.

## Final answer

Give: your plan, the files you added or changed, the test results with coverage numbers, which Omega APIs you used
and how resume works, and anything you could not do.
