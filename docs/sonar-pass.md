# SonarQube Pass Report

## Analysis Summary

- **Project Key**: `DB00708_test-gap-crew`
- **Branch**: `main`
- **Quality Gate Status**: OK
- **Coverage**: 90.8%
- **Duplication**: 0.8%
- **Time Read**: 2026-12-17 11:16:47 UTC

## SonarQube Tools Called

- `mcp__sonarqube__get_project_quality_gate_status`
- `mcp__sonarqube__search_sonar_issues_in_projects`
- `mcp__sonarqube__search_security_hotspots`
- `mcp__sonarqube__get_component_measures`

## Open Issues Analysis and Resolution

| Rule | File:Line | Severity | Status / Resolution |
| --- | --- | --- | --- |
| `typescript:S4036` | `crew/src/gatekeeper.ts:321` | MINOR | left, because `git` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/scout.ts:310` | MINOR | left, because `npx` system command depends on system environment `PATH` resolution |
| `typescript:S2245` | `crew/src/writer.ts:188` | MAJOR | fixed |
| `tssecurity:S8707` | `crew/src/reporter.ts:160` | MAJOR | left, because `prRecordsPath` is an internal path for reading PR record artifacts inside runs directory |
| `typescript:S7773` | `crew/src/reporter.ts:324` | MINOR | fixed |
| `tssecurity:S8707` | `crew/src/reporter.ts:597` | MAJOR | left, because `reportsDir` constructs report output directory paths from configured night ID |
| `tssecurity:S8707` | `crew/src/reporter.ts:604` | MAJOR | left, because `jsonPath` writes report output files within configured night reports directory |
| `tssecurity:S8707` | `crew/src/reporter.ts:605` | MAJOR | left, because `htmlPath` writes report output files within configured night reports directory |
| `typescript:S4036` | `crew/src/verifier.ts:58` | MINOR | left, because `git` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/verifier.ts:62` | MINOR | left, because `git` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/verifier.ts:84` | MINOR | left, because `git` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/verifier.ts:224` | MINOR | left, because `npx` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/verifier.ts:293` | MINOR | left, because `npx` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/writer.ts:121` | MINOR | left, because `git` system command depends on system environment `PATH` resolution |
| `typescript:S4036` | `crew/src/writer.ts:135` | MINOR | left, because `git` system command depends on system environment `PATH` resolution |
| `typescript:S8786` | `crew/src/writer.ts:269` | MAJOR | fixed |
| `typescript:S7773` | `src/helpers.ts:55` | MINOR | left, because issues in `src/` (the colord library under test) are to be left alone per instructions |
| `typescript:S7773` | `src/plugins/minify.ts:34` | MINOR | left, because issues in `src/` (the colord library under test) are to be left alone per instructions |
