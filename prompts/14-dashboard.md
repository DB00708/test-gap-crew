# Task 14: A one-page dashboard judges can open without cloning

Build a static dashboard at `docs/index.html` that GitHub Pages will serve from the `docs/` folder. A judge opens one link and understands, in 30 seconds, what the crew did and the before-and-after numbers. No build step, no framework, no external scripts, fonts or CDNs: one HTML file, one CSS file (`docs/dashboard/style.css`) and one JS file (`docs/dashboard/app.js`). Charts are inline SVG drawn by `app.js`. It must work in a current desktop and phone browser, light and dark (`prefers-color-scheme`).

## Data

Every number on the page comes from `docs/dashboard/data.json`. Never hard-code a number in HTML or JS. Write `crew/src/dashboard-data.ts`, exporting `buildDashboardData(docsDir: string)`, and a script entry `crew/src/dashboard-data-run.ts` with no command-line arguments that runs it on `<repo>/docs` and writes `docs/dashboard/data.json`. It reads:

- `docs/nights/<nightId>/report.json` and `docs/nights/<nightId>/log.jsonl` for each folder in `docs/nights/` (today: `2026-12-18-official`, `2026-12-18-plug`, `2026-12-18-proof`, `2026-12-20-proofset`; more may be added).
- `docs/dashboard/mutation-score.json` if it exists, shape `{ "before": { "score": number, "killed": number, "survived": number, "total": number, "label": string }, "after": { ...same } }`. If it is missing, the page hides the mutation-score card.

`data.json` holds: per night the headline, runFacts, fileScores, proofSet and the verdict timestamps (for a cumulative "mutants killed over time" line), the `resumed` and `segment_ended` timestamps, and for the plug night the time of the kill (the last event before the `resumed` event) and the `skippedFinal` count. Add tests in `crew/test/dashboard-data.test.ts` with small fixtures.

## Page, top to bottom

1. **Hero.** Title "test-gap-crew", one line: "Agents that find the bugs your tests miss, and add the tests overnight." Then big before → after cards from the official night (`2026-12-18-official`): mutation score before → after (from mutation-score.json), surviving mutants worked on → left (worked on, and worked on minus killed), tests merged to main, unattended hours, human touches (always 0, label it "human inputs during the run"), cost.
2. **The night as a timeline.** SVG line of cumulative verdicts against time for the official night, with markers for the segment boundary and the resume. Label start and end times in UTC.
3. **Pull the plug.** Plug night: "kill -9 after N verdicts → restart → resumed, skipped N finished keys, 0 repeated", with the times.
4. **Per file.** Table from the official night's fileScores: file, worked on, killed, merged, needs you, not merged, with a small bar per row. Total row.
5. **Proof set.** From the latest night that has `proofSet.enabled`: each bug's id, its changelog line, caught by the crew's tests (yes/no), caught by the original tests (yes/no). Show "caught X of Y" honestly.
6. **How it works.** Five boxes with arrows: Scout → Writer (Tirion) → Verifier → Gatekeeper (SonarQube gate) → Reporter, each with one short line. Say that Omega runs each step as a durable step with a journal.
7. **Honest misses.** From the data: needs-you count, killed but not merged, proof set misses.
8. **Links.** Repo, SonarQube project (https://sonarcloud.io/project/overview?id=DB00708_test-gap-crew), the official run log branch, the morning report (`morning-report/report.html`), and `how-it-was-built.md`.

Use plain words a non-engineer can read. Show each number with its unit. Keep the page under 200 KB.

## Rules

- Do not change `.github/workflows/`, `src/`, `tests/` outside `crew/`, `proof-set/`, or anything under `docs/nights/`.
- Do not delete, skip or weaken existing tests.
- Run `cd crew && npm run build && npm test`, then `node crew/dist/src/dashboard-data-run.js` from the repo root so `docs/dashboard/data.json` exists. All tests must pass.
- End with a short list of changed files.
