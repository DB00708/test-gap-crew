# test-gap-crew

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

## Pull-the-plug test

Setting `pull_plug_after` to a number greater than 0 kills the night process with `kill -9` after that number of verdicts and restarts it.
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
