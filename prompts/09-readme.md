# Task 09: Rewrite the top-level README so it works from a fresh clone

The top-level `README.md` is out of date (its Status still says Day 1), and its steps fail from a fresh clone: `npm run build:crew` fails because the crew's own dependencies (TypeScript 5) are not installed by the root `npm ci`. CI installs them with `npm ci --prefix crew`.

Rewrite `README.md`. Read `crew/README.md`, `.github/workflows/night.yml`, `.github/workflows/tirion.yml`, `.github/workflows/ci.yml` and `docs/sonar-pass.md` first, and keep every fact consistent with them. Keep it short and plain: short sentences, one action per step.

## Sections, in this order

1. **What it is**: one paragraph. Agents find untested behaviour in a real library (surviving Stryker mutants in colord) and add tests overnight. Built for WeMakeDevs Night Shift (17-23 Dec 2026).
2. **How it works**: Scout, Writer (Tirion), Verifier, Gatekeeper, Reporter, each one line, plus one line saying Omega (`@future-agi/omega-*`) runs each step as a durable step with a journal, so a killed night resumes without repeating work. Add one line on how SonarQube is used: Scout ranks files by Sonar coverage, the Gatekeeper merges only after the `SonarCloud Code Analysis` gate passes, and Tirion reads Sonar issues through the SonarQube MCP Server during build runs (`docs/sonar-pass.md`).
3. **Quick start (fresh clone)**: numbered steps that work on a clean machine with Node 22:
   1. `git clone https://github.com/DB00708/test-gap-crew.git && cd test-gap-crew`
   2. `npm ci`
   3. `npm ci --prefix crew`
   4. `npm run build:crew`
   5. `npm run test:crew`
   6. `npm test` (colord's own tests)
4. **Run a night on GitHub Actions**: the repository secrets and variables it needs (`GEMINI_API_KEY`, `SONAR_TOKEN`, optional `CREW_GITHUB_TOKEN`; variables `SONAR_ORGANIZATION`, `SONAR_PROJECT_KEY`), then the `night.yml` inputs as a short table (night_id, files, max_queue, cost_cap_usd, timeout_minutes, segments, segment_minutes, pull_plug_after), with one `gh workflow run` example.
5. **Pull-the-plug test**: how `pull_plug_after` kills the night with `kill -9` and restarts it, and what to look for in the log (`resumed` with `skippedFinal`, Rule 2 of the self-check).
6. **Reading results**: logs and reports land on branch `night-logs/<night_id>-<run_number>` (`log.jsonl`, `omega-journal.json`, `report.json`, `report.html`, `store.json`).
7. **Links**: SonarQube Cloud project `https://sonarcloud.io/project/overview?id=DB00708_test-gap-crew`; target library colord by Vlad Shilov, MIT, with `NOTICE` holding the pinned commit; original colord README in `docs/colord-README.md`.
8. **Layout**: the folders, one line each, matching the repository as it is now.

## Rules

- Only change `README.md`.
- Do not invent numbers, links or features. If something is not in the files above, leave it out.
- Before you finish, run the Quick start steps 2-6 yourself and say whether each passed.
