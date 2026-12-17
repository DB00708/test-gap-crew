# Task 6: a night longer than 6 hours, as a chain of GitHub jobs

The rules need one unattended run of 6 hours or more. A GitHub-hosted job stops at 6 hours.
So one night must run as a chain of jobs in one workflow run. Each job (a "segment") works for at most
about 5.5 hours, saves the crew's state, and the next job resumes from that state with Omega.

Read `docs/design.md` ("Reliability", "Omega"), all of `crew/`, and `.github/workflows/night.yml` first.

Do not change `src/` or `tests/` (the colord copy). Never edit anything inside `node_modules`.
Keep `"build": "tsc"` in `crew/package.json`.

## Part A: crew code

1. Add `CREW_STOP_AFTER_MINUTES` to `crew/src/config.ts` (positive integer, optional; no default limit).
2. In `crew/src/night.ts`, when that many minutes have passed since this process started:
   - do not start a new key; let a key that is already being written or verified finish;
   - run the Gatekeeper for what is accepted so far and write a partial report (`isPartial: true`);
   - log `{ agent: "runner", event: "segment_ended", detail: { reason: "deadline" } }`;
   - exit with code 0.
3. On resume (a later segment with the same night id and the same state files), the Scout step must be replayed
   from the Omega journal. It must not run Stryker again. Keys already in a final state are skipped.
   The Gatekeeper must not open a second PR or merge twice for keys it already handled.
4. When the Gatekeeper fails for a file group (git or GitHub API error), write a `pr_blocked` record to
   `log.jsonl` with a short reason and no token, and show those keys in the report as blocked.
   Today the error is only in the Omega journal.
5. Tests with fakes only:
   - With `CREW_STOP_AFTER_MINUTES` and a fake clock, segment 1 stops after 2 of 5 keys and exits 0;
     segment 2 with the same state finishes the other 3 keys; the fake Scout ran once; no key was written twice.
   - A Gatekeeper failure gives a `pr_blocked` record in `log.jsonl` and in `report.json`.

## Part B: `.github/workflows/night.yml`

1. Add inputs `segments` (1 to 4, default "1") and `segment_minutes` (default "320").
2. Turn the job into a reusable sequence: jobs `segment-1` to `segment-4`. Each later segment has
   `needs:` on the one before, runs only when its number is not more than `segments`, and runs even if the one
   before failed or timed out (`if: ${{ !cancelled() && ... }}`). Each segment has `timeout-minutes: 350`.
3. Each segment sets `CREW_STOP_AFTER_MINUTES` to `segment_minutes`, and all segments use the same night id.
4. State hand-off: at the end of each segment (`if: always()`), upload the night's state folder
   (store, `log.jsonl`, `omega-journal.json`, reports) with `actions/upload-artifact@v4`, name `night-state`,
   `overwrite: true`. At the start of each later segment, download it with `actions/download-artifact@v4`
   to the same path before the night starts.
5. Keep the "Save Night Logs and Summary" step, but run it only in the last segment that runs,
   and keep it pushing the logs to the `night-logs/<id>-<run number>` branch.
   Move shared setup steps into a composite action or repeat them; keep it simple and readable.
6. Keep `persist-credentials: false`, the git identity, and the `GITHUB_TOKEN` and Tirion settings as they are.

## Rules

- Keep the code small and clear. Keep every existing test passing and `crew/src` coverage at 80% or more.
- Do not call the real Tirion, any model, or the real GitHub API from a test. Never add a secret.
- Before you finish, run exactly this from a clean state and paste the output:
  `cd crew && rm -rf node_modules dist && npm ci && npm run build && npm test`

## Final answer

What you changed, the pasted output, and anything you could not do. List only files you really changed.
