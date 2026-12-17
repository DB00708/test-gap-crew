# test-gap-crew

Agents that find untested behaviour in a real library and add the missing tests overnight.

Built for WeMakeDevs Night Shift (17-23 Dec 2026).

## How it works

1. **Scout** runs Stryker mutation testing and SonarQube Cloud coverage, and picks code that the tests do not check.
2. **Writer** (Tirion) writes a new test for one gap.
3. **Verifier** runs the test several times and checks that it kills the mutant.
4. **Gatekeeper** checks the SonarQube Cloud quality gate.
5. **Reporter** writes a timestamped log of each step.

Omega runs the schedule and the handoffs between the agents.

## Target library

The target is [colord](https://github.com/omgovich/colord) by Vlad Shilov, MIT licensed.
A copy is in this repository. See `NOTICE` for the pinned upstream commit.
The original colord README is in `docs/colord-README.md`.

## Layout

- `src/` - Original colord library source code.
- `tests/` - Original colord unit test suite.
- `crew/` - Test-Gap Crew package (Node 22 ESM TypeScript package).
  - `crew/src/` - Crew core modules (`config.ts`, `store.ts`, `runlog.ts`, `ids.ts`).
  - `crew/test/` - Unit tests for crew modules.
- `docs/` - Design documentation and specifications.
- `prompts/` - Task prompt files for Tirion.
- `.github/workflows/` - CI pipeline definitions (`ci.yml`, `tirion.yml`).

## Run the crew

Build and test the crew package:

```bash
# Build the crew package
npm run build:crew

# Run crew unit tests with coverage
npm run test:crew
```

Run target library (colord) tests:

```bash
npm test
```

## Status

Day 1: The colord copy, Stryker setup, CI pipeline, and crew skeleton package are in place.
