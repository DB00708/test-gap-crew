# Demo Script: test-gap-crew

Total Duration: 2 minutes 50 seconds (5 parts)

---

## Part 1: The Chore (20 seconds)

- **What is on screen**: The morning summary report (`report.html`) displaying surviving Stryker mutants and test coverage gaps in the `colord` library.
- **Exact place to open**: `night-logs/2026-12-18-official/report.html` on log branch `night-logs/2026-12-18-official-9`
- **Voice-over**:
  > A surviving mutant is a bug that existing unit tests miss. The report also scores a proof set: 5 real past bugs from colord's history, undone in a scratch copy; today the crew's tests catch 2 of them.
  > Here in the morning report from the official night, we see the uncovered code gaps flagged for automated remediation.

---

## Part 2: Tirion at Work (40 seconds)

- **What is on screen**: The Omega worker delegating a mutant payload to the Writer agent, executing a headless Tirion session that authors a new TypeScript unit test.
- **Exact place to open**: `crew/src/writer.ts`, then a test the Writer wrote on a night, such as `tests/crew/hex.3eef4ba7004b.test.ts` from crew PR 25, and that night's `night-logs/2026-12-18-plug/log.jsonl` (the `try_started` and `try_finished` lines for that key)
- **Voice-over**:
  > The Omega worker hands one surviving mutant to the Writer. Tirion runs headlessly, analyzing the mutant's code diff and writing a targeted unit test to cover the gap.

---

## Part 3: Proof with No Model (30 seconds)

- **What is on screen**: Verifier logs executing 5 deterministic test suite reruns and Stryker mutation testing reporting the mutant status as Killed without model calls.
- **Exact place to open**: `crew/src/verifier.ts` and `night-logs/2026-12-18-proof/omega-journal.json` on branch `night-logs/2026-12-18-proof-7`
- **Voice-over**:
  > The Verifier runs five deterministic test reruns and Stryker mutation testing with no model call. Stryker confirms the mutant is Killed, proving the fix with zero extra API cost.

---

## Part 4: Pull the Plug (40 seconds)

- **What is on screen**: Terminal showing process kill (`kill -9` at 2026-12-18T04:49:58Z after 6 verdicts), and restart log showing `resumed` with `skippedFinal: 6` and no key repeated.
- **Exact place to open**: `night-logs/2026-12-18-plug/omega-journal.json` on branch `night-logs/2026-12-18-plug-8`
- **Voice-over**:
  > We tested crash resilience by pulling the plug with `kill -9` six verdicts into the night. On restart, Omega logged resumed, skipped 6 completed verdicts, and repeated no keys.

---

## Part 5: Merge on the Gate (40 seconds)

- **What is on screen**: PR 26 held by a red check from a slow unit test, PR 28 fixing it, PR 26 passing the `SonarCloud Code Analysis` gate and merging, alongside official night log timestamps 6 hours or more apart.
- **Exact place to open**: Pull Request 26, Pull Request 28, SonarQube Cloud overview (`https://sonarcloud.io/project/overview?id=DB00708_test-gap-crew`), and `night-logs/2026-12-18-official/omega-journal.json` on official night log branch `night-logs/2026-12-18-official-9`
- **Voice-over**:
  > One PR was held by a red check from a slow test until fixed in PR 28, merging after the SonarQube gate passed. The official log's first and last timestamps run over six hours apart across chained segments.
