# test-gap-crew

**colord's mutation score went from 79.87% to 84.73%: 124 bugs its tests used to miss are now caught (513 surviving mutants down to 389). The official run was one 7-hour night with no human input: the crew killed 94 of the 95 surviving mutants it picked in [colord](https://github.com/omgovich/colord), merged its tests to main through the SonarQube quality gate, and spent $6.96.**

**Dashboard:** https://db00708.github.io/test-gap-crew/

A surviving mutant is a small planted bug (for example `>` changed to `>=`) that every existing test still passes. Each one is a bug the tests would let through. A maintainer can't hunt hundreds of them by hand; this crew does it overnight and opens one small, test-only PR per file.

- **Morning report:** [docs/morning-report/report.html](docs/morning-report/report.html) (download and open it in a browser) and [report.json](docs/morning-report/report.json)
- **Run log:** [runs/2026-12-18-official](runs/2026-12-18-official) has the 7-hour log in plain words and in full. All its files are on branch [`night-logs/2026-12-18-official-9`](https://github.com/DB00708/test-gap-crew/tree/night-logs/2026-12-18-official-9/night-logs/2026-12-18-official): 06:11 to 13:15 UTC, 2 chained segments, 1 resume that skipped 55 finished steps
- **Pull-the-plug test:** `kill -9` after 6 verdicts; the restart logged `resumed`, skipped 6 finished keys and repeated none (branch `night-logs/2026-12-18-plug-8`)
- **Honest misses:** 1 mutant needs a person (a timeout that may be an equivalent mutant); 22 killed tests for `hslString.ts` were blocked by a PR-branch bug, fixed in PR 43, and the 17 still missing were landed in PR 48; the proof set's 5 real past bugs are caught 2 of 5 by the crew's tests (5 of 5 by the original tests)
- **How Tirion built it:** [docs/how-it-was-built.md](docs/how-it-was-built.md)
- **Tools used:** Tirion was the main coding tool: it wrote the crew's code and every test the crew added to colord. Claude Code was the other AI tool: it planned the work, wrote the prompts, workflows and small review fixes, and redesigned the dashboard. [Who did what](docs/how-it-was-built.md#who-did-what)

## What it is

Agents find untested behaviour in a real library (surviving Stryker mutants in colord) and add tests overnight. Built for WeMakeDevs Night Shift (17-23 Dec 2026).

## How it works

- **Scout**: Reads coverage and runs Stryker mutation testing to pick untested code gaps.
- **Writer (Tirion)**: Writes a targeted unit test to cover a mutant or code gap.
- **Verifier**: Runs deterministic checks to confirm the new test passes and kills the mutant.
- **Gatekeeper**: Commits accepted tests, creates pull requests, and merges them when checks pass.
- **Reporter**: Generates morning summary reports in JSON and HTML format.

Omega (`@future-agi/omega-*`) runs each step as a durable step with a journal, so a killed night resumes without repeating work.
Scout ranks files by Sonar coverage, the Gatekeeper merges only after the `SonarCloud Code Analysis` gate passes, and Tirion reads Sonar issues through the SonarQube MCP Server during build runs (`docs/sonar-pass.md`).

## Quick start (fresh clone)

1. `git clone https://github.com/DB00708/test-gap-crew.git && cd test-gap-crew`
2. `npm ci`
3. `npm ci --prefix crew`
4. `npm run build:crew`
5. `npm run test:crew`
6. `npm test`

## Run a night on GitHub Actions

### Required Secrets and Variables

Secrets:
- `GEMINI_API_KEY`: API key for Gemini models.
- `SONAR_TOKEN`: Token for SonarQube Cloud.
- `CREW_GITHUB_TOKEN` (optional): GitHub token for PR operations.

Variables:
- `SONAR_ORGANIZATION`: SonarQube Cloud organization name.
- `SONAR_PROJECT_KEY`: SonarQube Cloud project key.

### Workflow Inputs

| Input | Description | Default |
| --- | --- | --- |
| `night_id` | Identifier for the run (YYYY-MM-DD) | `""` |
| `files` | Comma-separated source files for Scout | `""` |
| `max_queue` | Maximum number of mutants queued | `5` |
| `cost_cap_usd` | Maximum model cost cap in USD | `3` |
| `timeout_minutes` | Timeout in minutes (max 350) | `120` |
| `segments` | Number of segments in chain (1 to 4) | `1` |
| `segment_minutes` | Minutes per segment | `320` |
| `pull_plug_after` | Pull-the-plug test: kill -9 after N verdicts (0 = off) | `0` |

### Trigger Example

```bash
gh workflow run night.yml -f files="src/colorModels/hex.ts" -f max_queue="5"
```

A short crash test you can watch in the Actions log:

```bash
gh workflow run night.yml -f night_id="crash-demo" -f files="src/colorModels/hwbString.ts" -f max_queue="3" -f pull_plug_after="1"
```

## Pull-the-plug test

Setting `pull_plug_after` to a number greater than 0 kills the night process with `kill -9` after that number of verdicts and restarts it.
The run log on GitHub Actions shows it live: each planted bug, each Tirion call and its test, the kill, and the resume (`CREW_LIVE=1`).
Upon restart, Omega reads the journal to resume execution, recording a `resumed` event with `skippedFinal` to satisfy Rule 2 of the self-check without repeating completed steps.

## Reading results

Logs and reports land on branch `night-logs/<night_id>-<run_number>` (`log.jsonl`, `omega-journal.json`, `report.json`, `report.html`, `store.json`).

## Links

- SonarQube Cloud project: https://sonarcloud.io/project/overview?id=DB00708_test-gap-crew
- Target library colord by Vlad Shilov, MIT, with `NOTICE` holding the pinned commit.
- Original colord README in `docs/colord-README.md`.

## Layout

- `.github/`: GitHub Actions workflow definitions and composite setup actions.
- `assets/`: Project static assets and media files.
- `crew/`: Test-Gap Crew worker package (Node 22 ESM TypeScript package).
- `docs/`: Design documentation, Sonar pass report, and original colord README.
- `prompts/`: Task prompt files for Tirion.
- `src/`: Target library (colord) source code.
- `tests/`: Target library (colord) unit test suite.
