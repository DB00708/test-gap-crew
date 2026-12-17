# Task 5: run a real night in GitHub Actions

Read `docs/design.md` ("Writer", "Gatekeeper", "Reliability", "Morning report spec"), `crew/README.md`,
`.github/workflows/tirion.yml` and all of `crew/`.

Do not change `src/` or `tests/` (the colord copy). Never edit anything inside `node_modules`.
Keep `"build": "tsc"` in `crew/package.json`.

## Goal

A person can start a real night from the Actions tab, with a queue limit and a cost cap, and read the morning
report and the run log afterwards, even though artifact downloads may not be available.

## Steps

1. Writer: add env `CREW_TIRION_ARGS` with extra Tirion flags, split on spaces, added after the fixed flags.
   The night uses it for `--build-provider-profile google --build-base-model gemini-3.5-flash`. Add a unit test.
   Also pass `--result-file` if Tirion's stdout is not one JSON object; read the Tirion 0.4.0 help with
   `tirion --help` only if `tirion` is installed, otherwise keep stdout parsing.

2. Add `.github/workflows/night.yml` (`workflow_dispatch`):
   - Inputs: `night_id` (default: today's date), `files` (optional, comma-separated source files for the Scout),
     `max_queue` (default `5`), `cost_cap_usd` (default `3`), `timeout_minutes` (default `120`, max `350`).
   - Permissions: `contents: write`, `pull-requests: write`, `checks: read`.
   - Steps: checkout with full history; setup Node 22.18; install Tirion 0.4.0 the same way as `tirion.yml`;
     store the model key from `secrets.GEMINI_API_KEY || secrets.MODEL_API_KEY` with `tirion auth set google`;
     the same optional Vortex step; `npm ci` at the root and in `crew/`; build the crew; run `npm run night` in `crew/`
     with the env for the inputs. For the Gatekeeper use `secrets.CREW_GITHUB_TOKEN` when it is set, otherwise
     `github.token`, and set `GITHUB_REPOSITORY`. Set the git user to `test-gap-crew-bot`.
   - Add a `--files` style option to the night runner (env `CREW_SCOUT_FILES`) that passes the files to the Scout.
   - Always, at the end (even after a failure or timeout): copy `runs/<night_id>/` and `reports/<night_id>/` into
     `night-logs/<night_id>/`, commit only that folder to the branch `night-logs/<night_id>-<run_number>`, and push it.
     Write the report headline and the paths into `$GITHUB_STEP_SUMMARY`.
   - Never push to main. Never print a secret.

3. Make the Scout's Stryker call use the root `stryker.config.json` and keep its runtime short when `CREW_SCOUT_FILES`
   is set (mutate only those files).

4. Update `crew/README.md` with how to start a night from the Actions tab and where to read the results.

## Rules

- Keep the code small and clear. Keep every existing test passing and `crew/src` coverage at 80% or more.
- Do not call the real Tirion, any model, or the real GitHub API from a test. Never add a secret.
- Before you finish, run exactly this from a clean state and paste the output:
  `cd crew && rm -rf node_modules dist && npm ci && npm run build && npm test`

## Final answer

What you changed, the pasted output, and anything you could not do. List only files you really changed.
