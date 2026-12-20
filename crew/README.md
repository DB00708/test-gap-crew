# Test-Gap Crew

The Test-Gap Crew runs durable worker steps using Omega and Tirion to automatically write unit tests for uncovered code and surviving mutants.

## Development & Night Shift Commands

- `npm run build`: Compiles TypeScript source and test files.
- `npm test`: Runs test suite and calculates coverage.
- `npm run night`: Runs a complete night shift loop on this repo using Omega's durable task API and the real `tirion` binary.
- `npm run report -- <night-id>`: Rebuilds the morning HTML and JSON reports for a given night shift ID.
- `npm run spike`: Runs the worker on one fixture queue item against the real `tirion` binary.

Note: Do not run `npm run night` or `npm run spike` in CI as they require the real `tirion` executable.

## Step Order

1. **Scout Pass**: Reads uncovered lines from SonarQube Cloud (or falls back to mutating source files) and runs Stryker to discover surviving mutants (`status: "Survived" | "NoCoverage"`). Builds stable queue items and store keys (`mutantId:srcHash12:testHash12`).
2. **Per-Mutant Processing Loop**:
   - Check if key or mutant is already in a final state (`accepted`, `needs_you`, `possible_bug`, `pr_blocked`, `skipped_cap`); skip if final.
   - Check cost cap (`CREW_COST_CAP_USD`); skip remaining as `skipped_cap` if reached.
   - **Writer Step (Try 1)**: Asks Tirion headless to write a test targeting the mutant, restricted to `tests/crew/`.
   - **Verifier Step**: Evaluates proposed test with 4 deterministic checks (diff check, 5 jest reruns on real code, Stryker mutant killed check, line coverage non-regression).
   - **Retry (Try 2)**: If Verifier rejects try 1, Writer tries a second time with the rejection reason included in the prompt, followed by Verifier check 2.
   - **Outcome Recording**: Final verdict (`accepted`, `possible_bug`, `needs_you`) is saved to `CheckpointStore`, `RunLog`, and Omega durable `JournalStore`.
3. **Gatekeeper Step**: Commits accepted tests to branch `night/<date>/<file-slug>` (or `possible_bug` tests to `night/<date>/possible-bugs`), creates/updates pull requests, waits for checks (CI, SonarQube gate), and squash-merges accepted PRs when checks pass. Skipped with a `blocked` log record if GitHub environment variables are missing.
4. **Reporter Step**: Reads `RunLog`, `CheckpointStore`, and PR records to write the morning report HTML and JSON files under `reports/<night-id>/`, and optionally sends a digest to `CREW_DIGEST_WEBHOOK`.
5. **Recovery**: If the process is killed (`SIGKILL` or reboot), Omega's journal recovery plan and `RunLog` replay skip finished steps (including Scout, Writer, Verifier, and Gatekeeper) and resume at the first unfinished step without duplicate PRs or merges.

## Proof set

The Proof set measures how many undone real past bug fixes from colord's CHANGELOG (defined in `proof-set/bugs.json`) are caught by the crew's test suite. Each bug is applied one at a time to a detached git worktree scratch copy of the repository. The crew tests are run to check if the regression is caught, followed by running the original test suite, after which the modified file is restored byte-for-byte.

To run the proof set evaluation manually:

```bash
node crew/dist/src/proofset-cli.js
```

Optional environment variables:
- `PROOF_SET_REF`: Git reference to evaluate (default: `HEAD`).
- `PROOF_SET_OUT`: File path for JSON result output (default: `proof-set-result.json`).

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `TIRION_SETTINGS_PATH` | Path to Tirion settings file | `./crew/tirion-settings.toml` |
| `TIRION_TIMEOUT_S` | Timeout in seconds for Tirion CLI execution | `900` |
| `SONAR_HOST_URL` | SonarQube Cloud API endpoint | `https://sonarcloud.io` |
| `SONAR_TOKEN` | SonarQube Cloud Bearer authentication token | (optional) |
| `SONAR_PROJECT_KEY` | SonarQube Cloud project key | (optional) |
| `CREW_MAX_QUEUE` | Maximum number of mutants queued per night | `80` |
| `CREW_MAX_TRIES` | Maximum Tirion tries per mutant key | `2` |
| `CREW_RERUNS` | Number of real-code Jest reruns in Verifier | `5` |
| `CREW_COST_CAP_USD` | Model spending cap in USD per night | `30` |
| `CREW_TEST_GLOB` | Test file matching glob pattern | `tests/crew/**/*.test.ts` |
| `GITHUB_TOKEN` | GitHub API access token for PR creation and merging | (optional) |
| `GITHUB_REPOSITORY` | Target repository (`owner/repo`) for GitHub API | (optional) |
| `CREW_DIGEST_WEBHOOK` | Webhook URL for posting morning report digest | (optional) |
| `CREW_SCOUT_FILES` | Comma-separated source files for Scout mutation | (optional) |
| `CREW_SCOUT_MAX_FILES` | Maximum number of uncovered source files kept by Scout | `5` |
| `CREW_SCOUT_MAX_RETRIES` | Maximum number of Scout retries per night | `1` |
| `CREW_TIRION_ARGS` | Extra Tirion CLI arguments split on spaces | (optional) |
| `CREW_REQUIRED_CHECKS` | Comma-separated required check-run names for Gatekeeper | `Build and Test,SonarCloud Code Analysis` |

## Starting a Night Shift in GitHub Actions

To start a real night shift from the GitHub Actions tab:

1. Go to the **Actions** tab in the repository.
2. Select the **Night Shift** workflow (`.github/workflows/night.yml`).
3. Click **Run workflow** and configure the optional inputs:
   - **Night ID (`night_id`)**: Identifier for the run (defaults to today's date YYYY-MM-DD).
   - **Files (`files`)**: Comma-separated source files for the Scout (e.g. `src/colorModels/hex.ts`).
   - **Queue limit (`max_queue`)**: Maximum number of mutants to process (default: `5`).
   - **Cost cap (`cost_cap_usd`)**: Maximum model cost in USD (default: `3`).
   - **Timeout (`timeout_minutes`)**: Workflow run timeout in minutes (default: `120`, max `350`).
4. Click **Run workflow** to start the job.

### Reading Results

After the night shift workflow completes:

- **Step Summary**: View the morning report headline and run facts directly in `$GITHUB_STEP_SUMMARY` on the GitHub Actions run summary page.
- **Log Branch**: The full run logs (`store.json`, `runlog.jsonl`, `omega-journal.json`, `report.json`, and `report.html`) are automatically committed and pushed to branch `night-logs/<night_id>-<run_number>` under `night-logs/<night_id>/`.

## Failure Cases Handling

- **Accepted tests deleted before commit**: Each mutant receives its own test file (`tests/crew/<stem>.<mutantId>.test.ts`), and accepted test content is stored in CheckpointStore to commit even if disk files are wiped by rollback.
- **Restart repeat self-check error**: Rule 2 flags a repeat only when two `try_started` events for the same try exist and the first already had `try_finished`.
- **Headline kill undercounting**: Headline counts every key with an `accepted` verdict as killed, whether merged or unmerged.
- **Model key or credit unavailable**: After 3 consecutive keys fail every try with key/credit errors (e.g. 401, 403, 429, quota), writing stops, a `runner` `model_unavailable` event is logged, remaining keys are marked `skipped_cap`, and the report states why.
- **Half-written last log line**: `RunLog.readRecords` drops an unparseable last line, logs `log_line_dropped`, and resumes; unparseable middle lines throw a clear line-number error.
- **Duplicate key queued**: Scout skips keys already in queue or store, and the night runner ignores duplicate queue entries.
- **Sonar API unavailable**: Logs `sonar_unavailable` and falls back to mutating source files.
- **PR check stays red**: The PR remains unmerged and the key is marked `pr_blocked`.
- **Cost cap reached**: Once logged spending passes `CREW_COST_CAP_USD` (e.g. $1), remaining keys are marked `skipped_cap`.

## Gatekeeper Required Checks

The Gatekeeper fails closed and only merges PRs when all required checks present on the head commit are completed with a `success` conclusion.

- Default required checks: `Build and Test,SonarCloud Code Analysis`.
- Override with environment variable `CREW_REQUIRED_CHECKS` (e.g. `CREW_REQUIRED_CHECKS="Build and Test"` to make Sonar check optional).
- `SonarCloud Code Analysis` is the quality gate check; `SonarQube Cloud Scan` runs the scan only and is not counted as the gate result.

## Decision Log

- The PRD's machine-sleep case does not apply: the night runs on GitHub Actions runners, and a long night is split into chained jobs that resume from the Omega journal. The pull-the-plug test covers a killed runner.

