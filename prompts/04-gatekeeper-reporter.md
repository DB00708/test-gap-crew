# Task 4: Gatekeeper, Reporter and a real end-to-end check

Read `docs/design.md` first, especially "Gatekeeper", "Reporter", "Contracts > PR record", "Reliability",
"Morning report spec" and "Evaluation and acceptance tests". Then read all of `crew/` (tasks 1 to 3).

Do not change any file in `src/` or `tests/` (that is the colord copy), except files under `tests/crew/` at run time.
Never edit anything inside `node_modules`. Fix the code instead.

## Goal

A night ends with accepted tests in pull requests that merge only on green checks, and a morning report
that a maintainer can read in 2 minutes, with every number taken from the log and the tool reports.

## Steps

1. Make a plan first and write it at the top of your final answer.

2. Add `crew/src/gatekeeper.ts` (design: "Gatekeeper"):
   - For each accepted key, commit its test file to the branch `night/<night-id>/<file-slug>`, one branch and one PR
     per source file. A `possible_bug` test goes to `night/<night-id>/possible-bugs`, with a PR that is never merged.
   - Use the GitHub REST API with `fetch` and the token from env `GITHUB_TOKEN`, and the repo from `GITHUB_REPOSITORY`
     (`owner/name`). Put all GitHub calls behind one small injectable client, so tests use a fake.
   - Find an open PR for the branch before you create one, so a restart never makes a second PR.
   - Merge with squash only when every check run on the PR head is completed and successful, including the
     SonarQube check when it exists. Waiting: check after each key, then every 2 minutes up to 30 minutes once the
     queue is empty; after that the key is `pr_blocked` and the PR stays open.
   - Never push to main, never force-push, never merge with a red or pending check.
   - Write `pr_updated`, `merged` and `blocked` records to the run log, and a `PrRecord` per PR.

3. Add `crew/src/reporter.ts` (design: "Morning report spec"), with no model call:
   - Build one data object from the run log, the checkpoint store, the PR records and `reports/mutation/mutation.json`.
   - Write `reports/<night-id>/report.json` and `reports/<night-id>/report.html` with all 8 sections in order.
   - The self-check grades the 4 rules from the log. A partial night says "partial" in the headline.
   - If env `CREW_DIGEST_WEBHOOK` is set, post a short digest (headline, needs-you count, report path) to it.
     Make the HTTP call injectable. Never print the webhook URL.
   - End the HTML with one light line, as the design says.

4. Wire both into `crew/src/night.ts` as Omega durable steps after the Verifier, so a restart never repeats a merge
   or a PR. `npm run night` runs the whole night. Add `npm run report -- <night-id>` to rebuild a report on demand.

5. Fix the end-to-end test `crew/test/e2e.test.ts` so it is a real acceptance check (still skipped unless `CREW_E2E=1`):
   - Run from the repo root (not `crew/`), on one small real colord file, with the real Scout and real Stryker.
   - Use a fake Tirion that writes a real jest test into `tests/crew/` that kills one real surviving mutant from the
     Scout's queue, then the real Verifier must return `accepted` with Stryker status `Killed`.
   - Clean up every file it made.

6. Tests in `crew/test/` with fakes only: Gatekeeper finds an existing PR, merges only on green, never merges on
   red or pending, marks `pr_blocked` after the wait limit, sends `possible_bug` to its own branch; Reporter writes all
   8 sections, marks a partial night, and its self-check fails when the log breaks a rule; a restart after a merge does
   not merge or open a PR again.

7. Update `crew/README.md` and `.env.example` with the new env variables and commands.

## Rules

- Keep the code small and clear. Keep coverage of `crew/src` at 80% or more, and keep every existing test passing.
- Fix every SonarQube issue that you can see in your own new code.
- Do not call the real Tirion, any model, or the real GitHub API from a test.
- Never add a secret, token or key to any file.
- Before you finish, run exactly these from a clean state and paste the output:
  `cd crew && rm -rf node_modules dist && npm ci && npm run build && npm test`
  and from the repo root: `npm ci && cd crew && CREW_E2E=1 node --test dist/test/e2e.test.js`

## Final answer

Give: your plan, the files you added or changed, the pasted outputs, how a restart avoids a second PR or merge,
and anything you could not do.
