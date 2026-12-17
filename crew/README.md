# Test-Gap Crew

The Test-Gap Crew runs durable worker steps using Omega and Tirion to automatically write unit tests for uncovered code and surviving mutants.

## Development & Night Shift Commands

- `npm run build`: Compiles TypeScript source and test files.
- `npm test`: Runs test suite and calculates coverage.
- `npm run night`: Runs a complete night shift loop on this repo using Omega's durable task API and the real `tirion` binary.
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
3. **Recovery**: If the process is killed (`SIGKILL` or reboot), Omega's journal recovery plan and `RunLog` replay skip finished keys and resume at the first unfinished step.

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
