# Task: a live view of the night, so a person can watch Tirion and Omega work

Today a night prints nothing while it runs. Everything goes to `runs/<nightId>/log.jsonl`.
Add a live view that prints one short, readable line per event to stdout when the
environment variable `CREW_LIVE` is `1`. When it is not `1`, print nothing new.

Read first: `crew/src/runlog.ts`, `crew/src/writer.ts`, `crew/src/night.ts`,
`crew/src/verifier.ts` (the `Verdict` type), `crew/test/runlog.test.ts`,
`crew/test/writer.test.ts`.

## 1. New file `crew/src/live.ts`

- `isLive(env = process.env): boolean`: true only when `env.CREW_LIVE === "1"`.
- `formatRecord(record: StepRecord): string | undefined`: a pure function. Each line starts with
  the UTC time `HH:MM:SS` from `record.ts`, then the agent name in capitals padded to 10
  characters, then the text. Use these texts:
  - `night_started`: `Night <nightId> started`
  - `queued`: `Missed bug found: <detail.file> line <detail.line>`
  - `verdict` with state `accepted`: `ACCEPTED: the test catches the bug`
  - `verdict` with any other state: `Rejected: <detail.verdict.reason, or the state>`
  - `resumed`: `OMEGA RESUMED from its journal. Finished bugs skipped: <detail.skippedFinal>`
  - `pr_updated`: `PR #<detail.prNumber> opened. Waiting for the SonarQube quality gate`
  - `merged`: `PR #<detail.prNumber> merged after the SonarQube quality gate passed`
  - `blocked`: `Blocked: <detail.reason>`
  - `night_ended`: `Night finished`
  - `try_started`, `try_finished` and every other event: return `undefined`
    (the Writer prints its own lines, see part 2).
- `formatTirionStart(item: QueueItem, tryNumber: number, bin: string): string[]`: lines, in order:
  - `TIRION starts (try <n>)`
  - `  Planted bug: <item.file>:<item.line>  <original>  ->  <replacement>`, with each
    code snippet put on one line and cut to 80 characters
  - `  $ <bin> -p "<write one test for this bug>" --format result-json`
    (print this fixed summary; never print the full argument list or any environment variable)
- `formatTirionResult(result: WriterResult): string[]`: lines, in order:
  - `TIRION finished: <status>, cost $<costUsd with 2 decimals>, session <sessionId>`, leaving
    out the cost or the session when it is missing
  - `  Tirion says: <finalText on one line, cut to 200 characters>` when there is a final text
  - when there is a diff: up to 12 added lines of it (lines that start with `+` but not `+++`),
    each indented by 4 spaces
- Import types with `import type` so that there is no import cycle at run time.

## 2. Use it

- `RunLog.append` in `crew/src/runlog.ts`: after the line is written to the file, when `isLive()`
  is true and `formatRecord(record)` returns text, print it with `console.log`.
- `runWriter` in `crew/src/writer.ts`: when live, print the start lines before the Tirion call and
  the result lines after it, for every way the function returns. Do this by renaming the current
  function body to a private helper and wrapping it. Do not change its behavior or return values.
- A failure to print must never stop the night.

## 3. Tests

Add `crew/test/live.test.ts` (node:test, same style as the other tests). Cover every event text
above, `isLive`, long and multi-line snippets, a missing cost, the 12-line limit, and that
`RunLog.append` prints only when `CREW_LIVE` is `1`. Restore `console.log` and the environment
after each test.

## Rules

- Change only `crew/src/live.ts`, `crew/src/runlog.ts`, `crew/src/writer.ts` and
  `crew/test/live.test.ts`. No new dependencies. Do not touch workflow files.
- Keep functions small so that SonarQube reports no new issues.
- Run `npm run build --prefix crew` and `npm run test --prefix crew`. Both must pass.
