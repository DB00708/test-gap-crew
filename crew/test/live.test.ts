import { describe, it, beforeEach, afterEach } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import {
  isLive,
  formatRecord,
  formatTirionStart,
  formatTirionResult,
} from "../src/live.js";
import { RunLog, StepRecord } from "../src/runlog.js";
import { QueueItem, WriterResult, runWriter } from "../src/writer.js";

describe("live view (live.ts)", () => {
  let originalEnv: NodeJS.ProcessEnv;
  let originalConsoleLog: typeof console.log;
  let loggedLines: string[];
  let tmpDir: string;

  beforeEach(() => {
    originalEnv = { ...process.env };
    originalConsoleLog = console.log;
    loggedLines = [];
    console.log = (...args: any[]) => {
      loggedLines.push(args.map(String).join(" "));
    };
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "live-test-"));
  });

  afterEach(() => {
    process.env = originalEnv;
    console.log = originalConsoleLog;
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe("isLive", () => {
    it("returns true only when CREW_LIVE is 1", () => {
      assert.strictEqual(isLive({ CREW_LIVE: "1" }), true);
      assert.strictEqual(isLive({ CREW_LIVE: "0" }), false);
      assert.strictEqual(isLive({ CREW_LIVE: "true" }), false);
      assert.strictEqual(isLive({}), false);
    });
  });

  describe("formatRecord", () => {
    const baseTs = "2026-12-20T14:32:05.123Z";

    it("formats night_started", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 1,
        agent: "runner",
        event: "night_started",
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 RUNNER     Night 2026-12-20 started"
      );
    });

    it("formats queued", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 2,
        agent: "scout",
        event: "queued",
        detail: { file: "src/sample.ts", line: 42 },
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 SCOUT      Missed bug found: src/sample.ts line 42"
      );
    });

    it("formats verdict with state accepted", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 3,
        agent: "verifier",
        event: "verdict",
        state: "accepted",
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 VERIFIER   ACCEPTED: the test catches the bug"
      );
    });

    it("formats verdict with state rejected (with reason in detail.verdict)", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 4,
        agent: "verifier",
        event: "verdict",
        state: "verifying",
        detail: {
          verdict: {
            reason: "Target mutant was not killed",
          },
        },
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 VERIFIER   Rejected: Target mutant was not killed"
      );
    });

    it("formats verdict with non-accepted state falling back to state when reason missing", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 5,
        agent: "verifier",
        event: "verdict",
        state: "possible_bug",
        detail: {},
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 VERIFIER   Rejected: possible_bug"
      );
    });

    it("formats resumed", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 6,
        agent: "runner",
        event: "resumed",
        detail: { skippedFinal: 3 },
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 RUNNER     OMEGA RESUMED from its journal. Finished bugs skipped: 3"
      );
    });

    it("formats pr_updated", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 7,
        agent: "gatekeeper",
        event: "pr_updated",
        detail: { prNumber: 42 },
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 GATEKEEPER PR #42 opened. Waiting for the SonarQube quality gate"
      );
    });

    it("formats merged", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 8,
        agent: "gatekeeper",
        event: "merged",
        detail: { prNumber: 42 },
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 GATEKEEPER PR #42 merged after the SonarQube quality gate passed"
      );
    });

    it("formats blocked", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 9,
        agent: "runner",
        event: "blocked",
        detail: { reason: "model_unavailable" },
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 RUNNER     Blocked: model_unavailable"
      );
    });

    it("formats night_ended", () => {
      const rec: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 10,
        agent: "runner",
        event: "night_ended",
      };
      const formatted = formatRecord(rec);
      assert.strictEqual(
        formatted,
        "14:32:05 RUNNER     Night finished"
      );
    });

    it("returns undefined for try_started, try_finished and unhandled events", () => {
      const rec1: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 11,
        agent: "writer",
        event: "try_started",
      };
      const rec2: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 12,
        agent: "writer",
        event: "try_finished",
      };
      const rec3: StepRecord = {
        schemaVersion: 1,
        ts: baseTs,
        nightId: "2026-12-20",
        seq: 13,
        agent: "runner",
        event: "skipped",
      };
      assert.strictEqual(formatRecord(rec1), undefined);
      assert.strictEqual(formatRecord(rec2), undefined);
      assert.strictEqual(formatRecord(rec3), undefined);
    });
  });

  describe("formatTirionStart", () => {
    function makeItem(orig: string, repl: string): QueueItem {
      return {
        schemaVersion: 1,
        key: "k1",
        mutantId: "m1",
        strykerId: "1",
        file: "src/math.ts",
        line: 15,
        columnStart: 1,
        columnEnd: 10,
        mutator: "EqualityOperator",
        original: orig,
        replacement: repl,
        status: "Survived",
        testFile: "test/math.test.ts",
        srcSha256: "hash1",
        testSha256: "hash2",
        queuedAt: "2026-12-20T14:32:05Z",
      };
    }

    it("formats standard start lines", () => {
      const item = makeItem("a === b", "a == b");
      const lines = formatTirionStart(item, 1, "tirion");
      assert.deepStrictEqual(lines, [
        "TIRION starts (try 1)",
        "  Planted bug: src/math.ts:15  a === b  ->  a == b",
        '  $ tirion -p "<write one test for this bug>" --format result-json',
      ]);
    });

    it("handles long and multi-line snippets", () => {
      const longOrig = "const x = " + "a".repeat(100) + ";\nconst y = 2;";
      const longRepl = "const x = " + "b".repeat(100) + ";\nconst y = 3;";
      const item = makeItem(longOrig, longRepl);
      const lines = formatTirionStart(item, 2, "/path/to/bin");

      assert.strictEqual(lines[0], "TIRION starts (try 2)");
      assert.strictEqual(
        lines[2],
        '  $ /path/to/bin -p "<write one test for this bug>" --format result-json'
      );

      const bugLine = lines[1];
      assert.ok(bugLine.startsWith("  Planted bug: src/math.ts:15  "));
      assert.ok(!bugLine.includes("\n"), "Line must not contain raw newlines");
      assert.ok(bugLine.includes("  ->  "));
    });
  });

  describe("formatTirionResult", () => {
    it("formats result with all fields present", () => {
      const res: WriterResult = {
        status: "proposed",
        exitCode: 0,
        costUsd: 0.05,
        sessionId: "sess-123",
        finalText: "I added a test case for equality.",
        diff: "--- a/test/math.test.ts\n+++ b/test/math.test.ts\n@@ -1,3 +1,5 @@\n+it('test', () => {\n+  expect(true).toBe(true);\n+});",
      };
      const lines = formatTirionResult(res);
      assert.deepStrictEqual(lines, [
        "TIRION finished: proposed, cost $0.05, session sess-123",
        "  Tirion says: I added a test case for equality.",
        "    +it('test', () => {",
        "    +  expect(true).toBe(true);",
        "    +});",
      ]);
    });

    it("handles missing cost", () => {
      const res: WriterResult = {
        status: "proposed",
        exitCode: 0,
        sessionId: "sess-456",
      };
      const lines = formatTirionResult(res);
      assert.deepStrictEqual(lines, ["TIRION finished: proposed, session sess-456"]);
    });

    it("handles missing session", () => {
      const res: WriterResult = {
        status: "no_change",
        exitCode: 0,
        costUsd: 0.02,
      };
      const lines = formatTirionResult(res);
      assert.deepStrictEqual(lines, ["TIRION finished: no_change, cost $0.02"]);
    });

    it("handles missing cost and missing session", () => {
      const res: WriterResult = {
        status: "failed_try",
        exitCode: 1,
      };
      const lines = formatTirionResult(res);
      assert.deepStrictEqual(lines, ["TIRION finished: failed_try"]);
    });

    it("cuts long multi-line final text to 200 characters on one line", () => {
      const longText = "Line 1: " + "A".repeat(150) + "\nLine 2: " + "B".repeat(100);
      const res: WriterResult = {
        status: "proposed",
        exitCode: 0,
        finalText: longText,
      };
      const lines = formatTirionResult(res);
      assert.strictEqual(lines.length, 2);
      const tirionSaysLine = lines[1];
      assert.ok(tirionSaysLine.startsWith("  Tirion says: "));
      const content = tirionSaysLine.substring("  Tirion says: ".length);
      assert.strictEqual(content.length, 200);
      assert.ok(!content.includes("\n"));
    });

    it("enforces 12-line limit on added diff lines", () => {
      const diffLines: string[] = ["--- a/file", "+++ b/file"];
      for (let i = 1; i <= 20; i++) {
        diffLines.push(`+line ${i}`);
      }
      const res: WriterResult = {
        status: "proposed",
        exitCode: 0,
        diff: diffLines.join("\n"),
      };
      const lines = formatTirionResult(res);
      assert.strictEqual(lines.length, 13); // 1 header line + 12 diff lines
      assert.strictEqual(lines[1], "    +line 1");
      assert.strictEqual(lines[12], "    +line 12");
    });
  });

  describe("RunLog.append integration with CREW_LIVE", () => {
    it("prints to console.log when CREW_LIVE is 1", () => {
      process.env.CREW_LIVE = "1";
      const log = new RunLog({ runsDir: tmpDir, nightId: "2026-12-20" });

      log.append({
        agent: "runner",
        event: "night_started",
        ts: "2026-12-20T14:32:05.123Z",
      });

      assert.strictEqual(loggedLines.length, 1);
      assert.strictEqual(
        loggedLines[0],
        "14:32:05 RUNNER     Night 2026-12-20 started"
      );
    });

    it("prints nothing when CREW_LIVE is not 1", () => {
      process.env.CREW_LIVE = "0";
      const log = new RunLog({ runsDir: tmpDir, nightId: "2026-12-20" });

      log.append({
        agent: "runner",
        event: "night_started",
      });

      assert.strictEqual(loggedLines.length, 0);
    });
  });

  describe("runWriter live output", () => {
    it("prints start and result lines when CREW_LIVE is 1", async () => {
      const item: QueueItem = {
        schemaVersion: 1,
        key: "k1",
        mutantId: "m1",
        strykerId: "1",
        file: "src/sample.ts",
        line: 10,
        columnStart: 1,
        columnEnd: 10,
        mutator: "EqualityOperator",
        original: "===",
        replacement: "==",
        status: "Survived",
        testFile: "test/sample.test.ts",
        srcSha256: "srchash",
        testSha256: "none",
        queuedAt: "2026-12-20T14:32:05Z",
      };

      const fakeRunner = {
        run: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({
            outcome: { status: "completed" },
            exit_code: 0,
            session_id: "sess-live-1",
            final_text: "Created unit test",
            usage: { turn: { estimated_usd_micros: 30000 } },
          }),
          stderr: "",
          timedOut: false,
          status: "completed",
        }),
      };

      const res = await runWriter(item, 1, undefined, {
        runner: fakeRunner as any,
        cwd: tmpDir,
        env: { CREW_LIVE: "1", CREW_TIRION_BIN: "tirion-test" },
      });

      assert.strictEqual(res.status, "no_change");
      assert.ok(loggedLines.length >= 4);
      assert.strictEqual(loggedLines[0], "TIRION starts (try 1)");
      assert.strictEqual(
        loggedLines[1],
        "  Planted bug: src/sample.ts:10  ===  ->  =="
      );
      assert.strictEqual(
        loggedLines[2],
        '  $ tirion-test -p "<write one test for this bug>" --format result-json'
      );
      assert.strictEqual(
        loggedLines[3],
        "TIRION finished: no_change, cost $0.03, session sess-live-1"
      );
      assert.strictEqual(
        loggedLines[4],
        "  Tirion says: Created unit test"
      );
    });
  });
});
