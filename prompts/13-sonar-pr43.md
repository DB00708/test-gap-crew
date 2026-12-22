# Task 13: Clear the SonarQube security finding on pull request 43

You have an MCP server named `sonarqube` for organization `db00708`, project `DB00708_test-gap-crew`. Use its tools for every Sonar fact. Do not guess Sonar data.

The quality gate on pull request 43 fails with "C Security Rating on New Code". The GitHub annotations do not name the issue.

## Steps

1. Use the `sonarqube` tools to list the open vulnerabilities and security issues on pull request `43` (not on `main`): rule key, file, line, message and the data flow if given.
2. Fix each one in `crew/src/` so the behaviour stays the same. Prefer removing the risky input over hiding it. Do not add `// NOSONAR`, do not change Sonar settings, and do not mark issues as safe.
3. Run `cd crew && npm run build && npm test`. All tests must pass. Do not delete, skip or weaken tests.
4. Write `docs/sonar-pr43.md` with each issue you read (rule, file:line, message) and what you changed.

If a `sonarqube` tool call fails, stop: write the exact error in `docs/sonar-pr43.md`, change no code, and end.

## Rules

- Do not change `.github/workflows/`, `src/`, `tests/` outside `crew/`, or `proof-set/`.
- End with a short list of changed files.
