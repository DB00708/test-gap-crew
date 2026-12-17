# Task 5b: fix the 3 bugs the first real night found

The first real night (`night.yml`, night id `2026-12-17-try1`, file `src/colorModels/hex.ts`) ran the whole crew.
The Writer wrote a test and the Verifier accepted it. Then three things went wrong.

Read all of `crew/` and `.github/workflows/night.yml` first.

Do not change `src/` or `tests/` (the colord copy). Never edit anything inside `node_modules`.
Keep `"build": "tsc"` in `crew/package.json`. Do not change any file in `.github/workflows/`.

## Bug 1: the GitHub token is written into `log.jsonl`

`crew/src/night.ts` logs `detail: { nightId, config }` on `night_started`. `config` holds `githubToken`.
GitHub push protection found the token in `night-logs/<id>/log.jsonl` line 1 and refused the push.

Fix:
1. Add a function in `crew/src/config.ts` that returns a copy of the config that is safe to log:
   every field whose name contains `token`, `key` or `secret` (any case) becomes `"[redacted]"` when it is set.
2. Log only that safe copy. Search all of `crew/src` for any other place that logs or writes `config`,
   environment values or a token, and fix those too.
3. Add a test: a night with `GITHUB_TOKEN=ghs_fake123` writes a `log.jsonl` that does not contain `ghs_fake123`.

## Bug 2: the Gatekeeper cannot push

`night.yml` checks out with `persist-credentials: false` on purpose, so Tirion never sees a token in `.git/config`.
The Gatekeeper ran `git push -u origin <branch>` and git said
`fatal: could not read Username for 'https://github.com'`.
Also, `runGit` in `crew/src/gatekeeper.ts` swallows every git error, so the Gatekeeper went on as if the push worked.

Fix:
1. For the push only, give git the token through the environment of that one git call, never through the command
   arguments and never through `.git/config`:
   `GIT_CONFIG_COUNT=1`, `GIT_CONFIG_KEY_0=http.https://github.com/.extraheader`,
   `GIT_CONFIG_VALUE_0=AUTHORIZATION: basic <base64 of "x-access-token:<token>">`.
   Only do this when `config.githubToken` is set.
2. Make `runGit` throw when git fails. The error message must not contain the token.
   When a commit or push fails for one file group, log a `pr_blocked` record with a short reason
   (no token in it), set those keys to `pr_blocked`, go back to `main`, and continue with the next group.
3. Tests with a fake git runner: the push call gets the extra-header environment, the arguments hold no token,
   and a failing push gives `pr_blocked` with no token in the log.

## Bug 3: the accepted record has no source file or test file

When the Verifier accepts a test, `night.ts` stores `{ key, mutantId, state, verdict, updatedAt }`.
The Gatekeeper reads `rec.file` and `rec.testFile`, finds neither, groups the key under `src/unknown.ts`,
and adds no test file to the commit.

Fix:
1. Every `store.set` in `night.ts` keeps `file`, `testFile` and `line` from the queue item
   (keep the fields already there).
2. If an accepted record still has no `testFile`, the Gatekeeper logs `pr_blocked` with reason `no_test_file`
   and does not commit or push.
3. If the Gatekeeper has nothing to add for a group (`git add` added no file), it must not commit or push.
4. Test: a night with fake Scout, Tirion and Verifier stores `file` and `testFile` on the accepted record,
   and the fake git runner gets `add <that test file>` and a branch named after the real source file,
   not `unknown`.

## Rules

- Keep the code small and clear. Keep every existing test passing and `crew/src` coverage at 80% or more.
- Do not call the real Tirion, any model, or the real GitHub API from a test. Never add a secret.
- Before you finish, run exactly this from a clean state and paste the output:
  `cd crew && rm -rf node_modules dist && npm ci && npm run build && npm test`

## Final answer

What you changed, the pasted output, and anything you could not do. List only files you really changed.
