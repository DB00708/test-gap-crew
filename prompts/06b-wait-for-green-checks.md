# Task 6b: the Gatekeeper must never merge before the checks are green

Night 3 (`2026-12-17-try3`) opened PR 8 and merged it 1 minute later, before CI and Sonar had started.
The checks passed later, but the crew merged without proof. That breaks the PRD rule
"merge only when CI and the Sonar gate are green".

The cause is `getCheckStatus` in `crew/src/gatekeeper.ts`. It "fails open": it returns
`{ completed: true, success: true }` when there is no repository, when the API answer is not ok,
when there are no check runs yet, and when an error is thrown.

Read all of `crew/` first.

Do not change `src/` or `tests/` (the colord copy). Never edit anything inside `node_modules`.
Keep `"build": "tsc"` in `crew/package.json`. Do not change any file in `.github/`.

## The rule: fail closed

1. A missing repository, a non-ok API answer, a thrown error, and an empty list of check runs all mean
   "not known yet". Return `completed: false, success: false`, with `ci: "pending"` and `sonarGate: "pending"`.
   Never return success for these.
2. Add a config value `requiredChecks` in `crew/src/config.ts`, read from the env `CREW_REQUIRED_CHECKS`
   (comma-separated check-run names). Default: `Build and Test,SonarCloud Code Analysis`.
   `SonarCloud Code Analysis` is the quality gate result. `SonarQube Cloud Scan` only runs the scan,
   and it passed on PR 9 while the gate failed, so it must not count as the Sonar gate.
3. Success needs every required check name to be present on the head commit, with `status: "completed"`
   and `conclusion: "success"`. If a name appears more than once, use the newest run (highest `id`).
4. A required check with conclusion `failure`, `cancelled`, `timed_out`, `action_required` or `stale`
   means `ci: "fail"` (or `sonarGate: "ERROR"` when the name contains `sonar`, any case).
   Any other check run that is not required can be in progress or failed; it does not block and does not allow a merge.
5. Ask the API with `?per_page=100` so a long list is not cut.
6. Just before the merge call, read the PR again. If its head SHA is not the SHA whose checks were green,
   do not merge; check again.
7. When the wait loop runs out of time, the result is `waiting` (keys stay `in_pr`), never `merged`.
   Log one `gatekeeper` record that says the checks did not finish in time.

## Tests (fake fetch, no network)

- No check runs yet: no merge.
- API answers 403, and fetch throws: no merge.
- `Build and Test` success but `SonarCloud Code Analysis` in progress: no merge.
- `SonarQube Cloud Scan` success but `SonarCloud Code Analysis` failure: blocked, no merge.
- Both required checks success, other checks still running: merge.
- `Build and Test` failure: blocked, no merge.
- Two `Build and Test` runs, the older failed and the newer passed: merge.
- Head SHA changed between the check and the merge: no merge with the old SHA.
- The wait time runs out: result `waiting`, no `merged` record.
- `CREW_REQUIRED_CHECKS=Build and Test` makes the Sonar check optional.

## Done means

`cd crew && npm ci && npm run build && npm test` passes, and the old tests still pass.
Write a short note at the end of `crew/README.md` (or create a "Gatekeeper" section) on the required checks and `CREW_REQUIRED_CHECKS`.
