# Task 4b: run the Gatekeeper and Reporter inside the night, and add the report command

Read `docs/design.md` ("Gatekeeper", "Reporter", "Reliability") and all of `crew/`.
Task 4 added `crew/src/gatekeeper.ts` and `crew/src/reporter.ts`, but `crew/src/night.ts` does not call them yet,
and there is no `npm run report` script.

Do not change `src/` or `tests/` (the colord copy). Never edit anything inside `node_modules`.
Keep `"build": "tsc"` in `crew/package.json`.

## Steps

1. In `crew/src/night.ts`, after the Verifier, run the Gatekeeper for accepted and possible_bug keys, and at the end of
   the night run the Reporter, each as an Omega durable step with `runOmegaDurableTaskEpoch` (same pattern as the
   existing steps: `stepId`, `stepKind`, `handler` returning `{ result: toJson(...) }`, results read from `receipt.steps`).
   A restart must replay a finished Gatekeeper step from the journal, so it never opens a second PR or merges twice.
   If `GITHUB_TOKEN` or `GITHUB_REPOSITORY` is not set, skip the Gatekeeper with a `blocked` log record that says why,
   and still write the report.
2. Add `"report": "node dist/src/reporter.js"` (or a small CLI file) so `npm run report -- <night-id>` rebuilds a report.
3. Tests with fakes only:
   - A night with fake Scout, Tirion, Verifier and GitHub client ends with a merged PR and a written report.
   - Kill the night with SIGKILL after the Gatekeeper merged and before the Reporter ran; on restart the fake GitHub
     client gets no second create or merge call, and the report is written.
   - Raise `crew/src/gatekeeper.ts` line coverage to 80% or more.
4. Update `crew/README.md`.

## Rules

- Keep the code small and clear. Keep every existing test passing and `crew/src` coverage at 80% or more.
- Do not call the real Tirion, any model, or the real GitHub API from a test. Never add a secret.
- Before you finish, run exactly this from a clean state and paste the output:
  `cd crew && rm -rf node_modules dist && npm ci && npm run build && npm test`

## Final answer

What you changed, the pasted output, and anything you could not do. List only files you really changed.
