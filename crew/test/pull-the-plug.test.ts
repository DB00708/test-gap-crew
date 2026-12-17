import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import { fork } from "node:child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { runNight } from "../src/night.js";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";

describe("Pull-the-plug resilience test", () => {
  let tmpDir: string;
  let reportPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "plug-test-"));
    const reportsDir = path.join(tmpDir, "reports/mutation");
    fs.mkdirSync(reportsDir, { recursive: true });
    reportPath = path.join(reportsDir, "mutation.json");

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

    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "src/file1.ts"), "export const a = 1;");
    fs.writeFileSync(path.join(tmpDir, "src/file2.ts"), "export const b = 2;");
    fs.writeFileSync(path.join(tmpDir, "src/file3.ts"), "export const c = 3;");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.FAKE_VERIFIER_DELAY_MS;
  });

  it("SIGKILL during key 2 verifier step, restart skips key 1 and finishes all keys", async () => {
    const nightId = "night-plug";
    const runsDir = path.join(tmpDir, "runs");
    const logFilePath = path.join(runsDir, nightId, "log.jsonl");

    let childScript = path.resolve("test/fixtures/night-child.mjs");
    if (!fs.existsSync(childScript)) {
      childScript = path.resolve("crew/test/fixtures/night-child.mjs");
    }
    assert.ok(fs.existsSync(childScript), "night-child.mjs must exist");

    process.env.FAKE_VERIFIER_DELAY_MS = "1000";

    const child = fork(childScript, [tmpDir], {
      env: {
        ...process.env,
        FAKE_VERIFIER_DELAY_MS: "1000",
      },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });

    child.stderr?.on("data", (d) => {
      console.error("[child stderr]:", d.toString());
    });

    let key1Finished = false;
    let key2Started = false;

    for (let attempts = 0; attempts < 50; attempts++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (fs.existsSync(logFilePath)) {
        const content = fs.readFileSync(logFilePath, "utf-8");
        const lines = content.split("\n").filter((l) => l.trim().length > 0);
        const records = lines.map((l) => JSON.parse(l));

        const key1Accepted = records.some(
          (r) => r.agent === "verifier" && r.state === "accepted"
        );
        const key2Writing = records.some(
          (r) => r.agent === "writer" && r.state === "writing" && r.try === 1
        );

        if (key1Accepted) key1Finished = true;
        if (key2Writing) key2Started = true;

        if (key1Finished && key2Started) {
          break;
        }
      }
    }

    assert.ok(key1Finished, "Key 1 should finish before process kill");

    // Kill child process with SIGKILL while key 2 is in flight
    child.kill("SIGKILL");

    await new Promise((resolve) => {
      child.on("exit", () => resolve(null));
    });

    // Now restart worker without delay
    delete process.env.FAKE_VERIFIER_DELAY_MS;

    let key1WriterCountOnRestart = 0;

    const writerOptions = {
      runner: {
        run: async (options: any) => {
          const prompt = options.profile?.args?.[1] || "";
          if (prompt.includes("src/file1.ts")) {
            key1WriterCountOnRestart++;
          }
          let testFile = "tests/crew/file1.test.ts";
          if (prompt.includes("src/file2.ts")) testFile = "tests/crew/file2.test.ts";
          if (prompt.includes("src/file3.ts")) testFile = "tests/crew/file3.test.ts";

          fs.mkdirSync(path.join(tmpDir, path.dirname(testFile)), { recursive: true });
          fs.writeFileSync(
            path.join(tmpDir, testFile),
            "test('x', () => expect(1).toBe(1));",
            "utf-8"
          );

          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_restart",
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

    const store = new CheckpointStore(path.join(runsDir, nightId, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    await runNight({
      nightId,
      cwd: tmpDir,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
    });

    assert.strictEqual(
      key1WriterCountOnRestart,
      0,
      "Key 1 should NOT be sent to Tirion again on restart"
    );

    const storeItems = Object.values(store.getAll());
    const finalMutants = new Set(
      storeItems
        .filter((item) => item.state === "accepted")
        .map((item) => item.mutantId)
    );
    assert.strictEqual(
      finalMutants.size,
      3,
      "All 3 mutants should end in final accepted state"
    );

    const records = runLog.readRecords();
    const resumedRecord = records.find((r) => r.event === "resumed");
    assert.ok(resumedRecord, "Log should contain a resumed record");
  });
});
