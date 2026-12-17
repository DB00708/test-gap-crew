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

## Status

Day 1: the colord copy and the Stryker setup are in. The crew code comes next, written with Tirion.
