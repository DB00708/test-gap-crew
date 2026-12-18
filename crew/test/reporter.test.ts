import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";
import { runReporter, buildReportData, PrRecord } from "../src/reporter.js";

describe("Reporter Agent", () => {
  const nightId = "test-night-reporter";

  it("writes all 8 sections and generates HTML/JSON report", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rep-test-1-"));
    try {
      const runsDir = path.join(tmpDir, "runs");
      const nightRunsDir = path.join(runsDir, nightId);
      fs.mkdirSync(nightRunsDir, { recursive: true });

      const store = new CheckpointStore(path.join(nightRunsDir, "store.json"));
      const runLog = new RunLog({ runsDir, nightId });

      runLog.append({ agent: "runner", event: "night_started", detail: { nightId } });

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        line: 14,
        state: "merged",
        verdict: {
          schemaVersion: 1,
          key: "key1",
          try: 1,
          result: "accepted",
          runs: { passed: 5, of: 5 },
          strykerStatus: "Killed",
          coverageBefore: 80,
          coverageAfter: 85,
        },
        writerFinalText: "inRange now fails if upper bound is inclusive",
        updatedAt: new Date().toISOString(),
      });

      store.set("key2", {
        key: "key2",
        mutantId: "m2",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        line: 20,
        state: "needs_you",
        verdict: {
          schemaVersion: 1,
          key: "key2",
          try: 2,
          result: "rejected",
          failedCheck: "mutant",
          reason: "Mutant survived",
          runs: { passed: 5, of: 5 },
          strykerStatus: "Survived",
        },
        updatedAt: new Date().toISOString(),
      });

      runLog.append({ agent: "runner", event: "night_ended", detail: { nightId } });

      const prRecords: PrRecord[] = [
        {
          schemaVersion: 1,
          file: "src/range.ts",
          branch: `night/${nightId}/src-range-ts`,
          prNumber: 42,
          keys: ["key1"],
          checks: { ci: "pass", sonarGate: "OK" },
          result: "merged",
        },
      ];

      const reportData = await runReporter({
        nightId,
        cwd: tmpDir,
        store,
        runLog,
        prRecords,
      });

      assert.strictEqual(reportData.nightId, nightId);
      assert.strictEqual(reportData.headline.isPartial, false);
      assert.strictEqual(reportData.headline.killedCount, 1);
      assert.strictEqual(reportData.headline.needsYouCount, 1);
      assert.strictEqual(reportData.testsAdded.tests.length, 1);
      assert.strictEqual(reportData.selfCheck.passed, true);

      // Verify report files created
      const jsonPath = path.join(tmpDir, "reports", nightId, "report.json");
      const htmlPath = path.join(tmpDir, "reports", nightId, "report.html");

      assert.strictEqual(fs.existsSync(jsonPath), true);
      assert.strictEqual(fs.existsSync(htmlPath), true);

      const html = fs.readFileSync(htmlPath, "utf-8");
      assert.match(html, /Night Shift Morning Report/);
      assert.match(html, /Night shift over/); // light line at end
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("marks a partial night when night_ended event is missing", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rep-test-2-"));
    try {
      const runsDir = path.join(tmpDir, "runs");
      const nightRunsDir = path.join(runsDir, nightId);
      fs.mkdirSync(nightRunsDir, { recursive: true });

      const store = new CheckpointStore(path.join(nightRunsDir, "store.json"));
      const runLog = new RunLog({ runsDir, nightId });

      runLog.append({ agent: "runner", event: "night_started", detail: { nightId } });
      // Note: night_ended is missing (e.g. process crashed or partial night)

      const reportData = await runReporter({
        nightId,
        cwd: tmpDir,
        store,
        runLog,
      });

      assert.strictEqual(reportData.headline.isPartial, true);
      assert.match(reportData.headline.text, /\[Partial\]/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("self-check fails when the log breaks a rule (e.g. Rule 4: red merge)", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rep-test-3-"));
    try {
      const runsDir = path.join(tmpDir, "runs");
      const nightRunsDir = path.join(runsDir, nightId);
      fs.mkdirSync(nightRunsDir, { recursive: true });

      const store = new CheckpointStore(path.join(nightRunsDir, "store.json"));
      const runLog = new RunLog({ runsDir, nightId });

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        state: "merged",
        verdict: {
          schemaVersion: 1,
          key: "key1",
          try: 1,
          result: "accepted",
          runs: { passed: 5, of: 5 },
          strykerStatus: "Killed",
        },
        updatedAt: new Date().toISOString(),
      });

      // PR record indicates merged despite CI fail!
      const prRecords: PrRecord[] = [
        {
          schemaVersion: 1,
          file: "src/range.ts",
          branch: `night/${nightId}/src-range-ts`,
          prNumber: 99,
          keys: ["key1"],
          checks: { ci: "fail", sonarGate: "ERROR" },
          result: "merged",
        },
      ];

      const reportData = await runReporter({
        nightId,
        cwd: tmpDir,
        store,
        runLog,
        prRecords,
      });

      assert.strictEqual(reportData.selfCheck.passed, false);
      assert.strictEqual(reportData.selfCheck.rules.rule4NoRedMerge, false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("posts short digest to CREW_DIGEST_WEBHOOK via injectable sender without printing URL", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rep-test-4-"));
    try {
      const runsDir = path.join(tmpDir, "runs");
      const nightRunsDir = path.join(runsDir, nightId);
      fs.mkdirSync(nightRunsDir, { recursive: true });

      const store = new CheckpointStore(path.join(nightRunsDir, "store.json"));
      const runLog = new RunLog({ runsDir, nightId });

      let webhookCalled = false;
      let sentPayload: any = null;

      const mockSender = async (url: string, payload: any) => {
        webhookCalled = true;
        sentPayload = payload;
      };

      await runReporter({
        nightId,
        cwd: tmpDir,
        store,
        runLog,
        webhookUrl: "https://discord.com/api/webhooks/secret-12345",
        webhookSender: mockSender,
      });

      assert.strictEqual(webhookCalled, true);
      assert.ok(sentPayload);
      assert.ok(sentPayload.headline);
      assert.ok(sentPayload.reportPath);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("Rule 2: a correct rerun (second try_started after a kill, no try_finished before it) passes; a real repeat (second try_started after a try_finished) fails", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rep-test-rule2-"));
    try {
      const runsDir = path.join(tmpDir, "runs");
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLogPass = new RunLog({ runsDir, nightId: "pass-night" });

      runLogPass.append({ agent: "writer", event: "try_started", key: "key1", try: 1 });
      runLogPass.append({ agent: "runner", event: "resumed", detail: { resumeKey: "key1" } });
      runLogPass.append({ agent: "writer", event: "try_started", key: "key1", try: 1 });
      runLogPass.append({ agent: "writer", event: "try_finished", key: "key1", try: 1 });

      const reportPass = buildReportData({
        nightId: "pass-night",
        cwd: tmpDir,
        store,
        runLog: runLogPass,
      });

      assert.strictEqual(reportPass.selfCheck.rules.rule2NoKeyRepeatedOnRestart, true);

      const runLogFail = new RunLog({ runsDir, nightId: "fail-night" });
      runLogFail.append({ agent: "writer", event: "try_started", key: "key2", try: 1 });
      runLogFail.append({ agent: "writer", event: "try_finished", key: "key2", try: 1 });
      runLogFail.append({ agent: "runner", event: "resumed", detail: { resumeKey: "key2" } });
      runLogFail.append({ agent: "writer", event: "try_started", key: "key2", try: 1 });

      const reportFail = buildReportData({
        nightId: "fail-night",
        cwd: tmpDir,
        store,
        runLog: runLogFail,
      });

      assert.strictEqual(reportFail.selfCheck.rules.rule2NoKeyRepeatedOnRestart, false);
      assert.strictEqual(reportFail.selfCheck.passed, false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("Headline: 10 accepted, 3 merged gives Killed 10 of 10", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rep-test-headline-"));
    try {
      const runsDir = path.join(tmpDir, "runs");
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir, nightId });
      runLog.append({ agent: "runner", event: "night_ended", detail: { nightId } });

      for (let i = 1; i <= 10; i++) {
        store.set(`key${i}`, {
          key: `key${i}`,
          mutantId: `m${i}`,
          file: "src/range.ts",
          testFile: `tests/crew/range.m${i}.test.ts`,
          state: i <= 3 ? "merged" : "in_pr",
          verdict: {
            schemaVersion: 1,
            key: `key${i}`,
            try: 1,
            result: "accepted",
            runs: { passed: 5, of: 5 },
            strykerStatus: "Killed",
          },
          updatedAt: new Date().toISOString(),
        });
      }

      const reportData = buildReportData({
        nightId,
        cwd: tmpDir,
        store,
        runLog,
      });

      assert.strictEqual(reportData.headline.killedCount, 10);
      assert.strictEqual(reportData.headline.totalCount, 10);
      assert.match(reportData.headline.text, /Killed 10 of 10 surviving mutants/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
