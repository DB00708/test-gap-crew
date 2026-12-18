# Task 08: Sonar pass with the SonarQube MCP tools

You have an MCP server named `sonarqube`. It connects to SonarQube Cloud for organization `db00708`, project `DB00708_test-gap-crew`. Use its tools for every Sonar fact in this task. Do not guess Sonar data.

If a `sonarqube` tool call fails, stop: write the exact error in `docs/sonar-pass.md`, change no code, and end. Never write an issue, rule key or number that a tool did not return. Never add type stub files (`*.d.ts`) or `!` non-null assertions to silence the compiler.

## Steps

1. Use the `sonarqube` tools to read:
   - the quality gate status of the project on branch `main`,
   - every open issue on `main` (bugs, code smells, vulnerabilities), with rule key, file, line and severity,
   - the security hotspots on `main`,
   - the coverage and duplication measures on `main`.
2. For each open issue in `crew/src/` or `crew/test/`, fix it in the code when the fix is safe and keeps behavior the same. Leave issues in `src/` (the colord library under test) alone.
3. Run `cd crew && npm run build && npm test`. All tests must pass. Do not delete, skip or weaken tests.
4. Write `docs/sonar-pass.md` with:
   - the quality gate status, coverage and duplication you read, and the time you read them,
   - a table of each issue: rule, file:line, severity, and "fixed" or "left, because ...",
   - the names of the `sonarqube` tools you called.
5. In `crew/README.md`, add a "Decision log" section (or add to it if it exists) with this entry:
   - "The PRD's machine-sleep case does not apply: the night runs on GitHub Actions runners, and a long night is split into chained jobs that resume from the Omega journal. The pull-the-plug test covers a killed runner."

## Rules

- Do not change `.github/workflows/`.
- Do not change `tsconfig.json`, `package.json` or lint settings to hide an issue.
- Do not add `// NOSONAR` or similar comments.
- End with a short list of changed files.
