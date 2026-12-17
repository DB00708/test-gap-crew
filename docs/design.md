# Test-Gap Crew: PRD, HLD and LLD for Night Shift

Design snapshot from 16 Dec 2026. The diagrams are in the original doc and are not copied here.

## Summary

The Test-Gap Crew is a team of five agents that runs every night and adds tests that catch bugs the current tests miss. It is the Night Shift entry: Tirion writes every test, Omega runs the team, and nothing merges until the SonarQube quality gate passes.

- **Input:** source files where SonarQube shows uncovered lines, and the mutants that Stryker plants in them that no test kills.
- **Work:** for each surviving mutant, Tirion writes one test in a test file. A checker with no model accepts it only if the test passes on real code and kills the mutant.
- **Output:** one pull request per source file, merged only when CI and the SonarQube gate pass, and a morning report.
- **Safety:** the crew edits test files only, never pushes to main, and saves progress after every step, so a kill and restart loses nothing.
- **Proof of value:** mutation score and coverage before and after, plus a count of real past bugs that the new tests catch.

## PRD

The product closes test gaps overnight without a person, and proves each new test with a check that uses no model.

**Decision this doc unblocks:** build the Test-Gap Crew from 17 Dec and have a 6-hour unattended run logged by 20 Dec.

**Readers:** you (builder and on call), and the Night Shift judges from Sonar, Future AGI and WeMakeDevs.

### Problem

Coverage says a line ran. It does not say a test checked the result. A *surviving mutant* is a small planted change (for example `>` to `>=`) that every test still passes. Each one is a bug your tests would miss. Teams know this but nobody has time to write these tests by hand, every day, for the code merged that day.

### Users

| User | What they want | When |
|---|---|---|
| Maintainer | Fewer bugs that tests miss, with no extra daytime work | Reads the morning report at 9 AM |
| Reviewer | Small PRs that are easy to trust | Reviews PRs that need a person |
| Judge | Proof that it runs alone, survives a kill and uses both tools well | During judging |

### Goals

1. Kill surviving mutants by adding tests, one mutant at a time.
2. Accept a test only on deterministic proof: it passes on real code 5 times, Stryker reports the mutant Killed, and line coverage does not drop.
3. Merge only through a PR whose CI and SonarQube quality gate pass.
4. Run 6 hours or more with nobody touching it, and resume after a kill without repeating work.
5. Write a morning report that a person can act on in 2 minutes.

### Non-goals

- Changing product code. The crew never fixes a bug it finds; it reports it.
- Pushing to main, or merging anything with a red check.
- Supporting many languages. One TypeScript library is the target.
- A web dashboard. The report is a static HTML page plus a digest.

### Requirements

| ID | Requirement | Priority |
|---|---|---|
| R1 | Scout builds the queue from SonarQube uncovered lines and Stryker survivors | Must |
| R2 | Writer calls Tirion headless for every test; no other tool writes tests | Must |
| R3 | Diff check rejects any edit outside test files, and any skip, only, retry, snapshot-only or no-assert test | Must |
| R4 | Verifier reruns the new test 5 times on real code and runs Stryker on the mutant's lines | Must |
| R5 | After 2 failed tries, the mutant goes to the needs-you list | Must |
| R6 | Gatekeeper opens one PR per source file, each on its own night branch and merges only when CI and the gate pass | Must |
| R7 | Every step is saved before the next starts; a restart skips finished keys | Must |
| R8 | An append-only log has a timestamp for every step | Must |
| R9 | Morning report with before and after scores, tests added, needs-you list, failures and cost | Must |
| R10 | Proof set: 3 to 5 real past bug fixes undone in a scratch copy, scored each morning | Should |
| R11 | Cost cap per night; the run stops writing new tests when it is reached | Should |

### Success metrics

All figures are targets (assumed), to be measured on the first full night (19 Dec); unattended hours are measured on the official run (20 Dec).

| Metric | Target | Measured from |
|---|---|---|
| Mutants killed per night | 30 or more | Verifier verdicts in the log |
| Accepted tests that later fail on main | 0 | CI on main |
| Mutation score gain per night | +5 points or more on the files touched | Stryker report before and after |
| Unattended hours | 6 or more, no human input | First and last log timestamps |
| Repeated work after a kill | 0 mutants | Keys in the log before and after restart |
| Model cost per night | $30 or less | Tirion usage in result-json |

### Every rule and criterion must be met

We must meet every qualifying rule and give judges evidence for every scoring line below. One missed rule removes the entry; one weak line costs more than a strong line gains, because finalists are close and the tie-break is the working-together score.

**Qualifying rules (all are pass or fail):**

- Use both Tirion and Omega, with Tirion as the main coding tool
- Public GitHub repo, started during the event (17 Dec 12:01 AM IST or later)
- SonarQube Cloud quality gate passing on main, on real code
- One run of 6 hours or more with no human input, with a timestamped log (answering an agent's question counts as touching it)
- Pull-the-plug test: kill the run, restart, and it resumes with no repeated work
- Demo video of 3 minutes or less that shows both tools and the pull-the-plug test
- Feedback form filled
- No employer code; own time and own equipment
- Omega packages only from @future-agi, never the @omega scope
- Submitted by 23 Dec 11:59 PM IST

**Scoring (finalists only, out of 100):**

| Line | Points | Judged by | What they look for | Our evidence |
|---|---|---|---|---|
| Tirion and SonarQube | 25 | Sonar | Tirion is central; issues found and fixed visibly; the gate passes on real code, not a near-empty repo | Every test written by Tirion, session id in the log; real MIT library; gate passing on main |
| Omega | 25 | Future AGI | Clear agent roles that hand off; saved progress with no repeats after restart; a long unattended run with a readable log | 5 agents that hand off through the store; a saved step per mutant; the 6-hour log |
| Working together | 20 | Sonar and Future AGI | Good: built with Tirion, runs on Omega. Better: Omega agents read SonarQube results and act. Best: every code change goes through Tirion and nothing merges until SonarQube passes | Scout reads SonarQube gaps; Writer sends every change to Tirion; Gatekeeper merges only on a passing gate (Best) |
| A real team would leave it running | 20 | WeMakeDevs | A real chore; work you can trust | Test-only edits; deterministic proof; one small PR per file; honest needs-you list |
| Demo | 10 | WeMakeDevs | 3 minutes or less, both tools, the pull-the-plug test | The 5-part demo outline in the build plan |

**Prizes and bonuses:** $1,500 for the best use of both tools (highest total), $1,000 best Tirion (Sonar picks), $1,000 best Omega (Future AGI picks); one cash prize per team. Bonus: Best Morning Report (AirPods 5, judged on clear, useful, honest about failures, fun). Bonus: best social post (Keychron). Draw: star the Omega repo (Apple HomeView).

### Lessons from HackerRank Orchestrate

You finished Orchestrate (13 Dec) at #249 of 4,448 with 74.4 of 100: AI interview 25.5 of 30, output CSV 22.5 of 30, chat transcript 3.0 of 10, and code about 23.4 of 30 (by subtraction). HackerRank says every top-10 entry was in the top quarter on all four signals, so one weak part cost the rank. [HackerRank: what 12,885 developers taught us](https://www.hackerrank.com/blog/what-12885-developers-taught-us-about-building-with-ai/), [Getting better at Orchestrate](https://www.hackerrank.com/blog/getting-better-at-orchestrate/).

| Orchestrate lesson | What we do in Night Shift |
|---|---|
| The transcript was a scored part we treated as a by-product (3 of 10) | Every scored item above is a deliverable with an owner and a day: the log, the morning report, the README and the video are built, not left to the end |
| One submission at the end, no feedback before it | Self-score against the table above every evening from 18 Dec; full dry-run submission package on 21 Dec |
| Top performers planned first and set constraints up front | This PRD; the Writer's prompt states every constraint (test files only, public API, no skip or retry) |
| Don't rely on a single model call; show the system around it | Verifier, exit-code handling, retries, the log and the needs-you path are the visible system |
| Run the full set, inspect failures, change, rerun | Each night runs the whole queue; rejected tests and reasons are in the report and feed the next try |
| Mark uncertainty; never output an unsupported label | needs_you and possible_bug states; a model never decides pass or fail |
| Builders who own and explain the design score higher | README and demo in first person: what I chose, why, and its failure modes; a decision log kept from day 1 |
| A broken build loses points | Fresh-clone test of the README steps before submitting; CI on every PR |
| Name specific files, schemas and thresholds | The contracts below fix every schema, flag and threshold |

## HLD

The crew is a fixed workflow with one agentic step. Only the Writer calls a model (through Tirion); every other agent is plain code, so every pass or fail is decided without a model.


Read it left to right: the Scout turns gaps into a queue, each mutant passes through Writer, Verifier and Gatekeeper, and every agent saves its step to the store before the next one starts.

### Promises

| Operation | What success promises | What may be lost |
|---|---|---|
| Nightly run | Every queued mutant ends in one of the 5 final states (merged, needs_you, possible_bug, pr_blocked, skipped_cap), and the log says which | Nothing; a crash resumes at the next unfinished key |
| Process one mutant | A test is accepted only if it touched test files only, passed 5 times on real code, Stryker reports the mutant Killed, and coverage did not drop | The Tirion call in flight when the plug is pulled; it reruns |
| Merge a PR | CI is green, coverage was uploaded, and the SonarQube quality gate passed on that PR | Nothing; a red PR stays open for a person |
| Morning report | Every number comes from the log and the Stryker and SonarQube reports, not from a model | Nothing |

**Invariants (must never happen):** an edit outside test files reaches a PR; a push to main; a red PR merged; a mutant processed twice after a restart; a new test that fails on real code deleted instead of reported.

### Components

| Component | Owns | Without it we fail at | Truth or copy |
|---|---|---|---|
| Scout | Queue of surviving mutants in files with uncovered lines | Knowing what to work on | Copy of Stryker and SonarQube results |
| Writer | One Tirion call per try, test files only | Writing any test (the Tirion line of the scorecard) | None; stateless |
| Verifier | Accept or reject verdict | Proving a test is real without a model | Its verdict is truth for that key |
| Gatekeeper | One night branch and PR per file, merge on green | Reaching the Best tier: nothing merges until SonarQube passes | GitHub is truth for PR state |
| Reporter | Morning report | The 2-minute read and the AirPods bonus | Copy of the log |
| Checkpoint store and run log | Step status per key, timestamps | The 6-hour log and the pull-the-plug test | Source of truth for progress |
| Omega worker | Schedule, handoffs, durable steps | Running unattended and resuming after a kill | Its saved steps back the store |

### Trust boundaries

- Tirion's output is untrusted until the Verifier passes it. The diff check runs before any test executes.
- Tirion runs with `--prompt-permission-mode fail-on-ask`, so it cannot stop and wait for a person at night.
- Secrets (model key, SonarQube token, GitHub token) live in the Omega profile env, never in the repo or the log.
- The Gatekeeper's GitHub token is the only write token: it pushes night/ branches and merges PRs, and branch protection blocks direct pushes to main.

### Numbers

All are assumed until the first full night. One mutant takes a Tirion session (3 to 6 min), 5 reruns of one test file (about 10 s) and one scoped Stryker run (30 to 60 s): about 5 to 8 min. Run serially, 6 hours fits 45 to 70 mutants. Tirion's docs show $0.39 to $0.54 per session as examples; with about 1.3 tries per mutant that is about $0.60 per mutant, or about $30 for 50.

The real limit is wall-clock time per Tirion session, not CPU. A second worker on a different file would double throughput, at the cost of more git branch handling. PR checks run on GitHub while the queue moves on, so waiting for the gate adds nothing to the time per mutant.

### What we deliberately didn't add

| Not added | Why | Add it when |
|---|---|---|
| A model judge for test quality | Stryker's Killed status is a yes or no proof | Never; the report's plain-English line comes from Tirion's final_text |
| A database | An append-only JSONL file and Omega's saved steps are enough for 70 keys | Several repos run at once |
| Parallel workers | Serial is simpler to resume and to explain in the demo | The first night shows fewer than 40 mutants finished |
| Product code fixes | A test-only crew can't break the product | Out of scope for Night Shift |

### Decision log

| Decision | Rejected | Why | Revisit when |
|---|---|---|---|
| Mutant is the unit of work | File as the unit | A kill mid-file loses less | Per-mutant overhead tops 30% |
| Verifier uses no model | LLM judge | Deterministic proof, no judge drift | Never |
| One PR per source file | One PR per night | Small PRs pass the gate and review faster | PR count tops 20 a night |
| Real MIT library, nothing planted | Seeded toy repo | Real gaps make the score credible | No library fits the 30 s test budget |

## LLD

Each agent is one Omega step that reads its input from the store, does one thing, and writes one result back before the next agent runs. A *key* is one mutant at one code state: `mutantId + sha256(source file) + sha256(test file)`. All numbers below are assumed or derived from flags; none are measured yet.

### Mutant state machine

Every key moves through these states. Each state has an exit, and each transition is written to the log before the next step starts.


A key that fails a check goes back to writing once with the reason; a second failure ends at needs_you. skipped_cap keys return to the next night's queue, and possible_bug keeps the failing test on the branch `night/<date>/possible-bugs` for a person to read.

### Scout

- **Does:** turns SonarQube gaps and Stryker survivors into queue items.
- **Input:** the SonarQube project key and the repo at the night branch's base commit.
- **Steps:** (1) read files with uncovered lines from SonarQube; (2) run `npx stryker run --incremental --mutate <file>` on those files only; (3) read `reports/mutation/mutation.json`; (4) write one queue item per mutant with status Survived or NoCoverage.
- **Results:** `queued(n)`, `nothing_to_do`, `sonar_unavailable` (falls back to all source files, logged), `stryker_failed` (run ends with a report).
- **Idempotent:** yes. A key already in the store in any final state is not queued again.
- **Bound:** at most 80 queue items a night (assumed), sorted by file, then line.

### Writer

- **Does:** asks Tirion for one test that kills one mutant.
- **Input:** one queue item.
- **Call:** `tirion -p <prompt> --format result-json --timeout 900 --prompt-permission-mode fail-on-ask --cd <repo>`, through Omega's `CommandSubagentRunner` with its timeout set to 960 s.
- **Prompt order (static to changing):** rules (edit test files only, public API only, no skip, only, retry or snapshot-only; end with one plain sentence naming the behaviour the test checks); the test framework and the matching test file path; the source file; the mutant (line, original, replacement); on try 2, why try 1 was rejected.
- **Results by exit code:** 0 and a diff = `proposed`; 0 and no diff = `no_change` (counts as a failed try); 1 = `failed_try`; 75 = `lost_connection` (rerun once, same try); 130 or 143 = `timed_out` (failed try); 2 or 3 = `config_error` (stop the night, report it).
- **Unknown outcome:** if the worker dies during the call, the try is not marked done, so it reruns on restart. The cost of the lost call is counted from Tirion's session usage when available, or marked unknown in the report.
- **Records:** `final_text`, `outcome`, `session_id` and `usage` from result-json, plus the diff.

### Verifier

- **Does:** decides accept or reject, with no model.
- **Checks, in order, stopping at the first fail:**
  1. Diff check: every changed path matches the test glob (for example `test/**/*.test.ts`); no `.skip`, `.only`, `retry`, `toMatchSnapshot` as the only assertion; at least one `expect`.
  2. Real code: run only the new test file 5 times; all 5 pass.
  3. Mutant: `npx stryker run --incremental --force --mutate <file>:<startLine>-<endLine>`; the target mutant id reports Killed.
  4. Coverage: line coverage of the source file is not lower than before.

- **Results:** `accepted`, `rejected(reason)`, `possible_bug` (check 2 fails the same way all 5 times and the failure points at the source line).
- **Rollback:** on reject, every path Tirion changed is restored and any new file removed (`git checkout` and `git clean` on those paths), so the next try starts clean and no edit to `src/` survives. A `possible_bug` test is first handed to the Gatekeeper, which commits it to `night/<date>/possible-bugs`.

### Gatekeeper

- **Does:** gets accepted tests merged through PRs.
- **Steps:** commit each accepted test to branch `night/<date>/<file-slug>`; open or update one PR per source file; once the file's last key is done, wait for checks; merge with squash only when CI, coverage upload and the SonarQube quality gate all pass. A `possible_bug` test goes to `night/<date>/possible-bugs` instead, with no merge, so a person can read it.
- **Results:** `merged`, `blocked(reason)`, `waiting` (checked after each mutant, then every 2 min once the queue is empty, up to 30 min, assumed; after that the key is `pr_blocked` and the PR stays open). Waiting never holds up the queue.
- **Idempotent:** the branch name is fixed per file and night, so a restart finds the open PR instead of making a second one.
- **Never:** pushes to main, force-pushes, or merges with any red or pending check.

### Reporter

- **Does:** writes the morning report from the log and the reports, with no model call.
- **Runs:** at the end of the night, and again on demand.
- **Results:** `report_written(path)`; a partial report if the night ended early, marked as partial.

## Contracts

Six contracts hold the crew together: the queue item, the step record in the log, the Tirion call, the Verifier verdict, the PR record and the config. Every record carries `schemaVersion`; readers ignore unknown fields, and fields are only ever added.

### Queue item (Scout to Writer)

```typescript
type QueueItem = {
  schemaVersion: 1;
  key: string;            // `${mutantId}:${srcHash12}:${testHash12}`
  mutantId: string;       // our own stable id: first 12 hex of sha256(file, mutator, start, end, replacement)
  strykerId: string;      // Stryker's own id from mutation.json; logs only, it can change between runs
  file: string;           // repo-relative, e.g. "src/range.ts"
  line: number;           // 1-based
  columnStart: number;
  columnEnd: number;
  mutator: string;        // e.g. "EqualityOperator"
  original: string;       // e.g. "<"
  replacement: string;    // e.g. "<="
  status: "Survived" | "NoCoverage";
  testFile: string;       // where the new test goes, e.g. "test/range.test.ts"
  srcSha256: string;
  testSha256: string;     // hash of testFile before any change ("none" if new)
  queuedAt: string;       // ISO 8601 with offset
};
```

### Step record (append-only log)

One JSON object per line in `runs/<night-id>/log.jsonl`. The log is the source of truth for progress; the morning report and the restart both read it.

```typescript
type StepRecord = {
  schemaVersion: 1;
  ts: string;             // ISO 8601, e.g. "2026-12-20T23:41:07+05:30"
  nightId: string;        // e.g. "2026-12-20"
  seq: number;            // strictly increasing within a night
  key?: string;           // absent on runner events (night_started, resumed, night_ended)
  agent: "scout" | "writer" | "verifier" | "gatekeeper" | "reporter" | "runner";
  event: "queued" | "try_started" | "try_finished" | "verdict" | "pr_updated"
       | "merged" | "blocked" | "skipped" | "resumed" | "night_started" | "night_ended";
  try?: 1 | 2;
  state?: "queued" | "writing" | "verifying" | "accepted" | "in_pr" | "merged"
       | "needs_you" | "possible_bug" | "pr_blocked" | "skipped_cap";  // on every key event
  detail?: Record<string, unknown>;  // small; no secrets, no full source
  costUsd?: number;       // Writer only, from Tirion usage when present
};
```

**Rules:** a key's state is the state on its last record. A restart replays the log, skips keys in a final state (`merged`, `needs_you`, `possible_bug`, `pr_blocked`, `skipped_cap`), and resumes the first key that is not final.

### Tirion call (Writer)

| Part | Value |
|---|---|
| Command | `tirion -p "<prompt>" --format result-json --timeout 900 --prompt-permission-mode fail-on-ask --cd <repo>` |
| Env (from the Omega profile) | `TIRION_SETTINGS_PATH` and the model key; Vortex is saved once per repo with tirion vortex setup --cloud eu --organization <org> --project <key> < token, and tirion vortex status --json is checked before each night |
| Stdout | one JSON object: `outcome.status, exit_code, exit_classification, final_text, session_id, usage (cost in millionths of a dollar; the total can be null until pricing is complete)` |
| Exit 0 | finished; read the git diff for the change |
| Exit 1 | failed, or Tirion wanted to ask a question (fail-on-ask) |
| Exit 2, 3 | bad command or unknown name: a config bug, stop the night |
| Exit 75 | connection to the provider lost: safe to rerun once |
| Exit 130, 143 | stopped by a signal or the 900 s timeout |

### Verifier verdict

```typescript
type Verdict = {
  schemaVersion: 1;
  key: string;
  try: 1 | 2;
  result: "accepted" | "rejected" | "possible_bug";
  failedCheck?: "diff" | "real_code" | "mutant" | "coverage";
  reason?: string;        // one line, shown in the report and in the try-2 prompt
  runs: { passed: number; of: 5 };
  strykerStatus?: "Killed" | "Survived" | "Timeout" | "RuntimeError" | "CompileError";
  coverageBefore?: number; // line %, source file
  coverageAfter?: number;
};
```

### PR record (Gatekeeper)

```typescript
type PrRecord = {
  schemaVersion: 1;
  file: string;
  branch: string;          // "night/2026-12-20/src-range-ts"
  prNumber: number;
  keys: string[];          // accepted keys in this PR
  checks: { ci: "pass" | "fail" | "pending"; sonarGate: "OK" | "ERROR" | "pending" };
  result: "merged" | "blocked" | "waiting";
};
```

### Config (.env.example)

```bash
# Tirion
TIRION_SETTINGS_PATH=./crew/tirion-settings.toml
TIRION_TIMEOUT_S=900
# SonarQube Cloud
SONAR_HOST_URL=https://sonarcloud.io
SONAR_TOKEN=
SONAR_PROJECT_KEY=
# GitHub
GITHUB_TOKEN=            # repo scope, used by the Gatekeeper only
# Crew
CREW_MAX_QUEUE=80
CREW_MAX_TRIES=2
CREW_RERUNS=5
CREW_COST_CAP_USD=30
CREW_TEST_GLOB=test/**/*.test.ts
CREW_SCHEDULE="0 23 * * *"   # 11 PM IST, Omega schedule
```

## Worked example

One mutant goes from queued to accepted in about 7 minutes, survives a kill on the way, costs one Tirion session, and later merges with its file's PR. The night is 19 Dec, when the pull-the-plug test is recorded. The file, the numbers and the ids are made up to show the shapes; the real library is chosen on 16 Dec.

### 1. The gap

`src/range.ts` line 14 has `return value >= min && value < max;`. SonarQube shows the line as covered. Stryker changes `<` to `<=`, every test still passes, so the mutant survives: no test checks `inRange(10, 0, 10)`.

### 2. Scout writes the queue item

```json
{"schemaVersion":1,"key":"a7c03e91d2f4:9f2c1a7be001:4b77e0d2c9aa","mutantId":"a7c03e91d2f4","strykerId":"412","file":"src/range.ts","line":14,"columnStart":36,"columnEnd":47,"mutator":"EqualityOperator","original":"value < max","replacement":"value <= max","status":"Survived","testFile":"test/range.test.ts","srcSha256":"9f2c1a7be001...","testSha256":"4b77e0d2c9aa...","queuedAt":"2026-12-19T23:02:11+05:30"}
```

### 3. Writer calls Tirion

```bash
tirion -p "$(cat runs/2026-12-19/prompts/a7c03e91d2f4-try1.txt)" --format result-json --timeout 900 --prompt-permission-mode fail-on-ask --cd .
```

The prompt, static part first:

```text
Rules: edit only test/range.test.ts. Use the public API from src/index.ts.
No .skip, .only, retries or snapshot-only checks. Every test needs an expect.
End with one plain sentence naming the behaviour the test checks.
Framework: Vitest.
Target: src/range.ts line 14. Stryker changed `value < max` to `value <= max`
and no test failed. Write one test that passes on the current code and fails
on that change.
```

Tirion exits 0. Its result-json (field names as Tirion's docs give them; values made up; where the cost sits inside usage is checked on the first run with a key):

```json
{"schema_version":1,"outcome":{"status":"completed"},"exit_code":0,"session_id":"ses_7k2p","final_text":"inRange now fails if the upper bound becomes inclusive.","usage":{"priced_subtotal_usd_micros":470000}}
```

The diff it left:

```typescript
it("excludes the upper bound", () => {
  expect(inRange(10, 0, 10)).toBe(false);
  expect(inRange(9, 0, 10)).toBe(true);
});
```

### 4. Verifier decides

1. Diff check: only `test/range.test.ts` changed; 2 `expect` calls; no skip, only or snapshot. Pass.
2. Real code: `npx vitest run test/range.test.ts` 5 times, 5 of 5 pass.
3. Mutant: `npx stryker run --incremental --force --mutate src/range.ts:14-14` reports mutant 412 Killed.
4. Coverage of `src/range.ts`: 81.2% before, 81.2% after (not lower). Pass.

```json
{"schemaVersion":1,"key":"a7c03e91d2f4:9f2c1a7be001:4b77e0d2c9aa","try":1,"result":"accepted","runs":{"passed":5,"of":5},"strykerStatus":"Killed","coverageBefore":81.2,"coverageAfter":81.2}
```

### 5. The plug is pulled, and the crew resumes

The log for this key, with the kill in the middle (schemaVersion and nightId left out to save space):

```text
{"ts":"2026-12-19T23:02:11+05:30","seq":118,"key":"a7c03e91d2f4:...","agent":"scout","event":"queued","state":"queued"}
{"ts":"2026-12-19T23:41:07+05:30","seq":205,"key":"a7c03e91d2f4:...","agent":"writer","event":"try_started","try":1,"state":"writing"}
{"ts":"2026-12-19T23:45:52+05:30","seq":206,"key":"a7c03e91d2f4:...","agent":"writer","event":"try_finished","try":1,"state":"verifying","costUsd":0.47}
   (process killed at 23:46:10, restarted at 23:47:30)
{"ts":"2026-12-19T23:47:31+05:30","seq":207,"agent":"runner","event":"resumed","detail":{"skippedFinal":6,"resumeKey":"a7c03e91d2f4:..."}}
{"ts":"2026-12-19T23:48:40+05:30","seq":208,"key":"a7c03e91d2f4:...","agent":"verifier","event":"verdict","try":1,"state":"accepted"}
```

The restart skips the 6 keys already final, finds key a7c03e91d2f4 in `verifying`, and reruns only the Verifier. Tirion is not called again, because `try_finished` was saved before the kill.

### 6. Gatekeeper and the report

The test joins PR #23 on branch `night/2026-12-``19``/src-range-ts`. Once the file's last key is done, CI passes and the SonarQube gate reports OK, so the PR is squash-merged. The morning report line, taken from Tirion's final_text, reads: "`inRange` now fails if the upper bound becomes inclusive (src/range.ts:14)."

## Reliability

A kill at any moment loses at most the one step in flight, and that step reruns on restart. This holds because every step appends its log record before the next step starts, and the restart reads only the log.

### Durable step order and the crash question

| Die after | Before | True on restart | What happens |
|---|---|---|---|
| queued | try_started | Key is queued | Writer starts try 1 |
| try_started | try_finished | Tirion may have written a test and been billed | Work tree is reset; the same try reruns (cost counted as unknown) |
| try_finished | verdict | Test file is on disk | Verifier reruns its 4 checks; Tirion is not called |
| verdict (accepted) | pr_updated | Test is accepted, not committed | Gatekeeper commits it; the fixed branch name finds any open PR |
| pr_updated | merged | PR is open | Gatekeeper reads PR state from GitHub (source of truth) and waits or merges |
| any | night_ended | Report not written | Reporter writes it from the log on the next start, marked partial if the night is over |

### Failure table

| Failure | Detection | Blast radius | What the crew does | Recovery |
|---|---|---|---|---|
| Tirion provider connection lost | exit 75 | One try | Reruns the same try once | Automatic |
| Tirion slow or stuck | exit 143 at 900 s | One try | Counts as a failed try | Try 2, then needs_you |
| Tirion asks a question | exit 1 (fail-on-ask) | One try | Counts as a failed try; the question goes in the try-2 prompt | Try 2 |
| Tirion bad config | exit 2 or 3 | Whole night | Stops the night and writes the report | Fix config, rerun |
| Model key or credit gone | exit 1 on 3 keys in a row (assumed rule) | Whole night | Stops writing; Verifier and Gatekeeper finish open work | Top up, rerun |
| Cost cap reached | Sum of costUsd in the log | Rest of the queue | Marks remaining keys skipped_cap | Next night |
| SonarQube Cloud down | API error in Scout, or gate pending past 30 min | Queue build, merges | Scout falls back to all files; PRs wait | After 30 min the PR is pr_blocked and stays open; the next night checks it again |
| Stryker crash | Non-zero exit | One key or the Scout pass | Key counts as a failed try; Scout failure ends the night | Rerun |
| Flaky new test | Fewer than 5 of 5 passes | One key | Rejected, reason in try-2 prompt | Try 2 |
| Test fails on real code every time | 0 of 5 and the failure is at the mutant line | One key | possible_bug; test kept on night/<date>/possible-bugs, never deleted | A person reviews |
| CI or gate red on a PR | GitHub checks | One file's PR | pr_blocked, no merge | A person reviews |
| Machine sleeps or reboots | Gap in log timestamps | Run time | Omega's schedule restarts the worker; resume from the log | Automatic |
| Log file corrupt (half-written last line) | JSON parse error on the last line | One record | The last line is dropped; that step reruns | Automatic |

### Pull-the-plug test (what we run and show)

1. Run it on the 19 Dec night, not the official 6-hour run, because a kill counts as touching the run. Start with at least 20 queued keys.
2. When about 6 keys are final, kill the process with `kill -9`.
3. Restart the worker.
4. Show the `resumed` record with `skippedFinal` and the resume key.
5. Show that no key has two `try_started` records for the same try, unless the first one has no `try_finished`.

## Morning report spec

The report tells a maintainer in 2 minutes what got safer overnight and what needs them, and every number in it comes from the log or a tool report. It is built for the Best Morning Report bonus: clear, useful, honest about failures, and a little fun.

### Sections, in order

1. **Headline:** one sentence, for example "Killed 38 of 52 surviving mutants; 3 need you; 1 may be a real bug."
2. **Before and after, per file:** mutation score and line coverage, from Stryker and SonarQube, with the change.
3. **Tests added:** one line each, the bug it now catches in plain words, with file:line and the PR link.
4. **Needs you:** possible bugs first (tests that fail on real code, kept on night/<date>/possible-bugs), then mutants not killed after 2 tries, marked "equivalent mutant?", each with the Verifier's reason.
5. **Honest failures:** rejected tests by reason (diff, flaky, mutant survived, coverage), Tirion retries and timeouts, blocked PRs.
6. **Run facts:** start and end time, hours unattended, restarts with the resume point, keys skipped by the cost cap, total cost.
7. **Self-check:** pass or fail on 4 rules graded from the log, with no model: every merged test has an accepted verdict; no key repeated after a restart; no edit outside test files reached a PR; no merge with a red check.
8. **Proof set (if built):** how many of the 3 to 5 undone real bug fixes the night's tests now catch.

### Rules

- Numbers come from code, never from a model. The plain-English line for a test is Tirion's final_text from the accepted try, checked against the diff; the Reporter makes no model call.
- A partial night says "partial" in the headline.
- Two outputs from one data file: `reports/<night-id>/report.html` in the repo, and a short digest (Discord webhook or email) with the headline, needs-you count and a link.
- The one light touch: a single line at the end, such as "Night shift over. 38 bugs can't sneak past anymore."

## Evaluation and acceptance tests

The crew is ready to submit when every test below passes and each scoring line in the PRD has its evidence on screen. The scoring lines and rules themselves are in the PRD section "Every rule and criterion must be met"; this section says how we check them.

### Unit tests with a fake Tirion

A fake `tirion` script returns scripted outcomes, so the Writer and Verifier are tested without model cost.

| Fake outcome | Expected result |
|---|---|
| exit 0, valid test diff | verifying |
| exit 0, no diff | failed try |
| exit 0, diff touches `src/` | rejected at diff check, `src/` restored |
| exit 0, test with `.skip` or no `expect` | rejected at diff check |
| exit 0, test passes 3 of 5 | rejected as flaky |
| exit 0, test passes 5 of 5 but mutant survives | rejected, reason in try-2 prompt |
| exit 1, then exit 1 | needs_you after try 2 |
| exit 75, then exit 0 | one rerun of the same try, then verifying |
| exit 143 | failed try |
| exit 2 | night stops, report written |

### Fault-injection tests

| Inject | Expected |
|---|---|
| `kill -9` between each pair of log events (6 cases) | Restart matches the crash table in Reliability; no repeated try |
| Half-written last log line | Line dropped, step reruns |
| Same key queued twice | Second is ignored |
| SonarQube API returns 500 | Scout falls back to all files and logs it |
| PR check stays red | pr_blocked, no merge |
| Cost cap set to $1 | Remaining keys marked skipped_cap |

### End-to-end acceptance (on the real repo)

- One full night: at least 30 mutants killed, 0 accepted tests failing on main afterwards
- 6-hour unattended run with first and last log timestamps 6 hours or more apart and no human input
- Pull-the-plug test passes as listed in Reliability
- SonarQube gate passing on main after the night's merges
- Morning report self-check passes all 4 rules
- README steps work from a fresh clone on a clean machine

### What these tests don't prove

- That a killed mutant was worth killing. Some surviving mutants are equivalent (the change makes no difference to behaviour), so a test for them is impossible; the needs-you list carries them.
- That a new test checks the intended behaviour and not an existing bug. The public-API rule and the possible_bug path reduce this; a person still reviews the report.
- Real cost per night, until the first night is measured.

## Build plan, risks and open questions

The spike on 17 Dec comes first because Omega's docs say its live test with a real coding CLI has not been run. If that spike fails, everything after it moves.


Each bar is one day's goal; the official 6-hour run is Sunday night, which leaves two evenings to fix anything before the deadline.

| Day | Done when |
|---|---|
| Wed 16 Dec | Tirion and Omega installed, SonarQube Cloud account ready, 2 libraries shortlisted |
| Thu 17 Dec | Public repo with the library imported in one commit, CI uploads lcov, SonarQube gate green on main; one Tirion headless call through `CommandSubagentRunner`; one Stryker run with `mutation.json` read |
| Fri 18 Dec | Scout, Writer and Verifier take one file end to end; `kill -9` and resume work |
| Sat 19 Dec | Gatekeeper merges a green PR; Reporter writes a report; first full night starts, with the pull-the-plug test recorded for the demo |
| Sun 20 Dec | Night-1 fixes done; official 6-hour run with the log |
| Mon 21 Dec | Proof set built; dry-run submission package and self-score against the PRD table |
| Tue 22 Dec | Demo video under 3 minutes; fresh-clone README test |
| Wed 23 Dec | Submit repo, SonarQube link, run log and video; feedback form; social post if entering; star Omega |

### Demo outline (3 minutes or less)

Five parts, about 2 min 50 s in all, recorded on 22 Dec from the 19 Dec and 20 Dec runs.

1. **The chore (20 s):** a surviving mutant is a bug the tests miss; show the morning report from the official run.
2. **Tirion at work (40 s):** the Omega worker hands one mutant to the Writer; Tirion's headless call and the test it writes.
3. **Proof with no model (30 s):** the Verifier's 5 reruns and Stryker reporting the mutant Killed.
4. **Pull the plug (40 s):** the 19 Dec kill, the restart, the resumed record, and no key repeated.
5. **Merge on the gate (40 s):** one PR held by a red check, one merged after the SonarQube gate passes, and the official log's first and last timestamps 6 hours or more apart.

### Risks

| Risk | Effect | What we do |
|---|---|---|
| Omega with a real coding CLI is untested | Writer can't run inside Omega | 17 Dec spike; fallback is an Omega step that runs Tirion with Node's `child_process` |
| Tirion cost per night is unknown | Night stops early | $30 cap; measure on night 1 |
| SonarQube per-file gaps API not confirmed | Scout can't read gaps | Fallback: Scout mutates all source files and logs it, as the Scout design says |
| Many equivalent mutants | Long needs-you list | Report them as "equivalent?" and exclude them from the score claim |
| Library tests run over 30 s | Fewer mutants per night | Pick a smaller library on 16 Dec |
| Judges doubt it is a real chore | Lower score on the real-team line | Frame it as nightly hardening of the day's merged code |
| Fri 18 Dec evening also holds your MongoDB Build Lab submission, and Sat 19 Dec may hold the Lenskart hackathon | Less build time on those days | Keep Sunday's official run fixed; move Gatekeeper work to Sunday morning if needed |

### Open questions

Still open:

1. Library: you chose colord on 16 Dec. The first Stryker dry run on 17 Dec confirms it; cron-parser is the fallback.
2. Digest by Discord webhook or email? You, by 19 Dec.
3. Where the cost sits inside Tirion's usage object. Seen on the first run with a model key, 17 Dec.

Settled on 16 Dec (Tirion 0.4.0 installed and run headless on Linux; schemas read):

- **Tirion headless:** runs with no screen. It needs a model key first (tirion auth set <provider>). Result fields: outcome.status, exit_code, exit_classification, final_text, session_id, usage. Exit 0 ok, 1 failed, 75 connection lost (safe to rerun), 130 or 143 timed out. --output-schema and --result-file are there if we need them.
- **Cost:** Tirion's docs give cost in millionths of a dollar: priced_subtotal_usd_micros, and total_usd_micros, which is null until pricing_complete. The crew adds the priced subtotal to COST_CAP_USD. Tirion also has its own --max-model-requests limit per call.
- **Vortex (SonarQube inside Tirion):** tirion vortex setup --cloud eu --organization <org> --project <key> < token, once per repo; tirion vortex status --json before each night.
- **SonarQube Cloud uncovered lines:** api/measures/component_tree?component=<key>&metricKeys=uncovered_lines,coverage&qualifiers=FIL&strategy=leaves for files; api/sources/lines?key=<key>:<path> for lines. Bearer token. Line field names checked on the first call.
- **Stryker mutant id:** a required string in the report schema (3.9.0). Stryker numbers mutants per run, so the same mutant can get another number. So mutantId is our own hash and strykerId is kept for logs. Statuses: Survived and NoCoverage go in the queue.

Library build notes for colord (from the 5-agent review, 16 Dec; nothing run yet):

- **Import:** no GitHub fork, because a fork carries history from before 17 Dec. Commit 1 is our scaffold. Commit 2 copies colord at one pinned upstream commit, keeps its LICENSE, and adds a NOTICE and a README credit. The event page says a fork of an open-source project is fine.
- **Remove at import:** colord’s own AGENTS.md and CLAUDE.md (Tirion would follow them), .changeset, and the release, size and benchmark workflows.
- **Test tools:** colord uses Jest 26, ts-jest 26 and TypeScript 4.2. Day 1 starts with a Stryker dry run. If Stryker refuses them, bump to Jest 29 and ts-jest 29 in the import commit.
- **Coverage:** colord already claims 100%, so SonarQube shows few uncovered lines. Scout falls back to mutating all files, and Stryker survivors fill the queue.
- **Test files:** colord keeps almost all tests in 2 big files. The Writer creates one new test file per source file (for example tests/colorModels/hex.test.ts), so per-file PRs never conflict.
- **Slow mutants:** leave tests/parse-complexity.test.ts (500 ms budget) out of Stryker and set a tight timeoutMS, because regex mutants can run very slowly.
- **Unkillable mutants:** some changes give the same result (for example > to >= in clamp). After 2 failed tries the key goes to needs_you, so the cost stays capped.
- **SonarQube:** set sonar.tests, exclude benchmarks, examples and docs, and review the Math.random and regex hotspots once. The gate shows Not computed until the second scan of main.
- **Night length:** 80 keys can run past 6 hours one at a time, so the runner stops taking new keys at 6.5 hours.

