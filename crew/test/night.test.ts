import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { runNight } from "../src/night.js";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";
import { loadCrewConfig } from "../src/config.js";

describe("Night Runner (Omega Durable Task Loop)", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "night-test-"));
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "src/file1.ts"), "export const a = 1;");
    fs.writeFileSync(path.join(tmpDir, "src/file2.ts"), "export const b = 2;");
    fs.writeFileSync(path.join(tmpDir, "src/file3.ts"), "export const c = 3;");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("processes 3 keys into right final states (accepted, possible_bug, needs_you) and second run skips them", async () => {
    const config = loadCrewConfig({ CREW_MAX_TRIES: "2" });
    const nightId = "night-1";

    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    let writerCalls = 0;

    const writerOptions = {
      runner: {
        run: async (options: any) => {
          writerCalls++;
          const prompt = options.profile?.args?.[1] || "";
          if (prompt.includes("src/file1.ts")) {
            fs.mkdirSync(path.join(tmpDir, "tests/crew"), { recursive: true });
            fs.writeFileSync(
              path.join(tmpDir, "tests/crew/file1.test.ts"),
              "test('1', () => expect(1).toBe(1));",
              "utf-8"
            );
          } else if (prompt.includes("src/file2.ts")) {
            fs.mkdirSync(path.join(tmpDir, "tests/crew"), { recursive: true });
            fs.writeFileSync(
              path.join(tmpDir, "tests/crew/file2.test.ts"),
              "test('2', () => expect(2).toBe(2));",
              "utf-8"
            );
          } else if (prompt.includes("src/file3.ts")) {
            fs.mkdirSync(path.join(tmpDir, "tests/crew"), { recursive: true });
            fs.writeFileSync(
              path.join(tmpDir, "tests/crew/file3.test.ts"),
              "test('3', () => expect(3).toBe(3));",
              "utf-8"
            );
          }
          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_mock",
              usage: { turn: { estimated_usd_micros: 100000 } },
            }),
            stderr: "",
            timedOut: false,
            status: "completed",
          };
        },
      } as any,
    };

    const verifierOptions = {
      gitRunner: async () => "M tests/crew/file1.test.ts",
      jestRunner: async (testFile: string) => {
        if (testFile.includes("file1")) {
          return { code: 0, stdout: "PASS", stderr: "" };
        }
        if (testFile.includes("file2")) {
          return {
            code: 1,
            stdout: "FAIL",
            stderr: "AssertionError at inRange (src/file2.ts:1:1)",
          };
        }
        return { code: 1, stdout: "FAIL", stderr: "some error" };
      },
      strykerRunner: async (file: string) => {
        if (file.includes("file1")) return { status: "Killed" };
        return { status: "Survived" };
      },
    };

    const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(
      reportPath,
      JSON.stringify({
        schemaVersion: "1",
        files: {
          "src/file1.ts": {
            mutants: [
              {
                id: "1",
                mutatorName: "EqualityOperator",
                replacement: "===",
                location: { start: { line: 10, column: 1 }, end: { line: 10, column: 5 } },
                status: "Survived",
              },
            ],
          },
          "src/file2.ts": {
            mutants: [
              {
                id: "2",
                mutatorName: "EqualityOperator",
                replacement: "===",
                location: { start: { line: 20, column: 1 }, end: { line: 20, column: 5 } },
                status: "Survived",
              },
            ],
          },
          "src/file3.ts": {
            mutants: [
              {
                id: "3",
                mutatorName: "EqualityOperator",
                replacement: "===",
                location: { start: { line: 30, column: 1 }, end: { line: 30, column: 5 } },
                status: "Survived",
              },
            ],
          },
        },
      }),
      "utf-8"
    );

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
    });

    const storeItems = Object.values(store.getAll());
    assert.strictEqual(storeItems.length, 3);

    const states = storeItems.map((i) => i.state);
    assert.ok(states.includes("accepted"), "Should have an accepted key");
    assert.ok(states.includes("possible_bug"), "Should have a possible_bug key");
    assert.ok(states.includes("needs_you"), "Should have a needs_you key");

    const totalWriterCallsRun1 = writerCalls;

    // Run a second night with same store & log
    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
    });

    // Writer should NOT have been called again on second run
    assert.strictEqual(writerCalls, totalWriterCallsRun1);
  });

  it("runs real runOmegaDurableTaskEpoch with FileOmegaDurableTaskJournalStore in a temp folder and proves Writer called once only on rerun", async () => {
    const config = loadCrewConfig({ CREW_MAX_TRIES: "1" });
    const nightId = "night-durable-real";

    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });
    const journalStore = new (await import("@future-agi/omega-core")).FileOmegaDurableTaskJournalStore(path.join(nightDir, "omega-journal.json"));

    let writerCalls = 0;

    const writerOptions = {
      runner: {
        run: async (options: any) => {
          writerCalls++;
          const prompt = options.profile?.args?.[1] || "";
          if (prompt.includes("src/file1.ts")) {
            fs.mkdirSync(path.join(tmpDir, "tests/crew"), { recursive: true });
            fs.writeFileSync(
              path.join(tmpDir, "tests/crew/file1.test.ts"),
              "test('1', () => expect(1).toBe(1));",
              "utf-8"
            );
          }
          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_real_omega",
              usage: { turn: { estimated_usd_micros: 50000 } },
            }),
            stderr: "",
            timedOut: false,
            status: "completed",
          };
        },
      } as any,
    };

    const verifierOptions = {
      gitRunner: async () => "M tests/crew/file1.test.ts",
      jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
      strykerRunner: async () => ({ status: "Killed" }),
      coverageMeasurer: async () => 100,
    };

    const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(
      reportPath,
      JSON.stringify({
        schemaVersion: "1",
        files: {
          "src/file1.ts": {
            mutants: [
              {
                id: "1",
                mutatorName: "EqualityOperator",
                replacement: "===",
                location: { start: { line: 10, column: 1 }, end: { line: 10, column: 5 } },
                status: "Survived",
              },
            ],
          },
        },
      }),
      "utf-8"
    );

    // First run
    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      journalStore,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
    });

    assert.strictEqual(writerCalls, 1, "Writer should be called once on first run");

    // Verify journal file exists on disk and contains entries
    const journalPath = path.join(nightDir, "omega-journal.json");
    assert.ok(fs.existsSync(journalPath), "Omega journal file must exist on disk");
    const journalContent = fs.readFileSync(journalPath, "utf-8");
    const journalRecords = journalContent.trim().startsWith("[")
      ? JSON.parse(journalContent)
      : journalContent
          .trim()
          .split("\n")
          .map((l) => JSON.parse(l));
    assert.ok(journalRecords.length > 0, "Journal records must be written to disk");

    // Second run with same nightId & real FileOmegaDurableTaskJournalStore
    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      journalStore,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
    });

    assert.strictEqual(writerCalls, 1, "Writer must NOT be called again on second run (replayed from journal)");
  });
});
