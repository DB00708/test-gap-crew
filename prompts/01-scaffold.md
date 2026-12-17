# Task 1: CI, SonarQube Cloud analysis, and the crew skeleton

Read `docs/design.md` first. It is the design for the Test-Gap Crew. Follow it.
Read `NOTICE` and `README.md` too.

This repository holds a copy of the colord library (`src/`, `tests/`) and will hold the crew in `crew/`.
Do not change any file in `src/` or `tests/`. Do not change colord's `package.json` except to add npm scripts.

## Goal

When you finish, a push to `main` runs CI, CI uploads coverage, and SonarQube Cloud can analyse the repository.
The crew has a tested skeleton that later tasks build on.

## Steps

1. Make a plan first and write it at the top of your final answer.

2. Add `.github/workflows/ci.yml`:
   - Triggers: push to `main`, pull requests, and `workflow_dispatch`.
   - Node 22.18 or later.
   - Job 1 runs colord's tests with coverage: `npm ci`, then Jest with `--coverage`, writing `coverage/lcov.info`.
   - Job 1 also builds and tests `crew/` with coverage, writing `crew/coverage/lcov.info`.
   - Job 2 runs after job 1 and runs the SonarQube Cloud scan with `SonarSource/sonarqube-scan-action` (pin a released version).
     It uses the `SONAR_TOKEN` secret. Pass the organization and project key from the repository variables
     `SONAR_ORGANIZATION` and `SONAR_PROJECT_KEY`. Skip job 2 with a clear message when these are not set.
   - Fetch full git history for the scan (`fetch-depth: 0`).

3. Add `sonar-project.properties`:
   - `sonar.sources=src,crew/src`
   - `sonar.tests=tests,crew/test`
   - `sonar.javascript.lcov.reportPaths=coverage/lcov.info,crew/coverage/lcov.info`
   - Exclude `node_modules`, `coverage`, `reports`, `dist` and `.stryker-tmp`.
   - Do not put the organization or project key in this file. CI passes them.

4. Create `crew/` as its own Node 22 TypeScript package (ESM, strict mode), separate from colord's old Jest and TypeScript versions:
   - `crew/package.json` with `@future-agi/omega-core`, `@future-agi/omega-sdk` and `@future-agi/omega-memory` (latest 1.x).
     Never use any package from the `@omega` scope.
   - A test runner with coverage that writes lcov (Vitest is fine).
   - `crew/src/config.ts`: load and validate the crew settings from the "Config (.env.example)" section of the design.
     Bad or missing values fail with a clear message. No secret is ever printed.
   - `crew/src/store.ts`: the checkpoint store from the design. It keeps one record per key
     (`mutantId:srcHash12:testHash12`) with its step status, saved to disk so that a killed process resumes.
     Use atomic writes (write a temp file, then rename).
   - `crew/src/runlog.ts`: the append-only run log from the "Step record" contract, one JSON line per step,
     with an ISO timestamp, written under `runs/`.
   - `crew/src/ids.ts`: `mutantId` = first 12 hex characters of sha256 of `file`, `mutator`, `start`, `end`, `replacement`,
     as the design says.
   - Unit tests for all four files in `crew/test/`, including a test that a store reopened after a crash keeps every saved key.

5. Add `.env.example` at the repository root, from the design's config section, with every secret empty.

6. Update `README.md`: add a short "Run the crew" section and a "Layout" section. Keep the colord credit.

## Rules

- Keep the code small and clear. Do not build the Scout, Writer, Verifier, Gatekeeper or Reporter yet. Later tasks do that.
- Every new source file has tests. Keep coverage of `crew/src` at 80% or more.
- Fix every SonarQube issue that you can see in your own new code.
- Run the colord tests and the crew tests before you finish, and report the results.
- Never add a secret, token or key to any file.

## Final answer

Give: your plan, the files you added or changed, the test results with coverage numbers, and anything you could not do.
