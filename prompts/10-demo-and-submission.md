# Task 10: Demo script and submission notes

Write two files. Use only facts from this prompt and from files in the repository. Where a number is not known yet, write `TBD (official night)` and nothing else in its place.

## Facts you may use

- Repository: https://github.com/DB00708/test-gap-crew (public).
- SonarQube Cloud project: https://sonarcloud.io/project/overview?id=DB00708_test-gap-crew. Quality gate on `main` is checked on every PR by the `SonarCloud Code Analysis` check.
- Tirion wrote the crew: prompts are in `prompts/`, each run's result is in `.tirion/run-N.json` and `.tirion/run-N-stderr.log`. Tirion read Sonar through the SonarQube MCP Server in run 23 (`docs/sonar-pass.md`).
- Omega (`@future-agi/omega-*`) runs each agent step as a durable step with a journal (`omega-journal.json` in each night's log branch).
- Proof night `2026-12-18-proof`: 4 of 4 surviving mutants killed, crew PRs 19 and 20 merged, self-check passed, $0.38. Log branch `night-logs/2026-12-18-proof-7`.
- Pull-the-plug night `2026-12-18-plug`: `kill -9` at 2026-12-18T04:49:58Z after 6 verdicts; restart logged `resumed` with `skippedFinal: 6`; Rule 2 passed (no key repeated); 24 of 24 killed; crew PRs 25, 26 and 27; $1.65. Log branch `night-logs/2026-12-18-plug-8`.
- Official night `2026-12-18-official`: started 2026-12-18 around 06:11 UTC, 2 chained segments of 200 minutes, $20 cap. Results TBD.
- One crew PR (26) was held by a red check (a slow unit test), then merged after the fix in PR 28 and a green re-run.

## File 1: `docs/demo-script.md`

A demo of 3 minutes or less, in five parts with times that add up to 2 min 50 s or less:
1. The chore (20 s): a surviving mutant is a bug the tests miss; show the morning report (`report.html`) from the official night.
2. Tirion at work (40 s): the Omega worker hands one mutant to the Writer; Tirion's headless call and the test it writes.
3. Proof with no model (30 s): the Verifier's 5 reruns and Stryker reporting the mutant Killed.
4. Pull the plug (40 s): the kill, the restart, the `resumed` record, and no key repeated.
5. Merge on the gate (40 s): one PR held by a red check, one merged after the SonarQube gate passes, and the official log's first and last timestamps 6 hours or more apart.

For each part give: what is on screen (file, page or command), the exact place to open it (path, branch, PR number), and one or two lines of voice-over in plain words.

## File 2: `docs/submission.md`

Short answers a person can paste into the submission form:
- Project name and one-line pitch.
- Repository link, SonarQube link, run log location (branch and files).
- How Tirion was used (it wrote the crew from the prompts; it is the Writer at night; it read Sonar through the MCP Server).
- How Omega was used (durable steps, journal, resume after kill, chained segments).
- How they work together.
- What does not work yet or was left out, honestly.

## Rules

- Only add these two files.
- No made-up numbers, links or features.
