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

    // A busy CI runner can take several seconds to finish key 1, so wait up to 30 s.
    for (let attempts = 0; attempts < 300; attempts++) {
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
          const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
          let testFile = match ? match[1] : "tests/crew/file1.test.ts";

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

  it("SIGKILL after Gatekeeper merged and before Reporter ran; restart makes 0 github calls and writes report", async () => {
    const nightId = "night-plug-gk";
    const runsDir = path.join(tmpDir, "runs");
    const markerPath = path.join(tmpDir, "gk_merged.marker");

    let childScript = path.resolve("test/fixtures/night-gatekeeper-child.mjs");
    if (!fs.existsSync(childScript)) {
      childScript = path.resolve("crew/test/fixtures/night-gatekeeper-child.mjs");
    }
    assert.ok(fs.existsSync(childScript), "night-gatekeeper-child.mjs must exist");

    const child = fork(childScript, [tmpDir], {
      env: {
        ...process.env,
        FAKE_GK_DELAY_MS: "3000",
      },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });

    child.stderr?.on("data", (d) => {
      console.error("[gk child stderr]:", d.toString());
    });

    let mergedMarkerFound = false;
    for (let attempts = 0; attempts < 100; attempts++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (fs.existsSync(markerPath)) {
        mergedMarkerFound = true;
        break;
      }
    }

    assert.ok(mergedMarkerFound, "Gatekeeper should merge before process kill");

    await new Promise((resolve) => setTimeout(resolve, 200));

    child.kill("SIGKILL");

    await new Promise((resolve) => {
      child.on("exit", () => resolve(null));
    });

    let createCallsOnRestart = 0;
    let mergeCallsOnRestart = 0;

    const fakeGithubRestart = {
      findOpenPullRequest: async () => null,
      createPullRequest: async () => {
        createCallsOnRestart++;
        return { number: 999, headSha: "sha999", state: "open" };
      },
      getCheckStatus: async () => ({
        completed: true,
        success: true,
        ci: "pass" as const,
        sonarGate: "OK" as const,
      }),
      mergePullRequest: async () => {
        mergeCallsOnRestart++;
        return true;
      },
    };

    const writerOptions = {
      runner: {
        run: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({
            outcome: { status: "completed" },
            exit_code: 0,
            session_id: "ses_restart_gk",
            usage: { turn: { estimated_usd_micros: 50000 } },
          }),
          stderr: "",
          timedOut: false,
          status: "completed",
        }),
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
      githubClient: fakeGithubRestart,
      gatekeeperOptions: { gitRunner: async () => "" },
    });

    assert.strictEqual(
      createCallsOnRestart,
      0,
      "Gatekeeper createPullRequest should NOT be called on restart (replayed from journal)"
    );
    assert.strictEqual(
      mergeCallsOnRestart,
      0,
      "Gatekeeper mergePullRequest should NOT be called on restart (replayed from journal)"
    );

    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    const reportHtmlPath = path.join(tmpDir, "reports", nightId, "report.html");
    assert.ok(fs.existsSync(reportJsonPath), "Report JSON must exist after restart");
    assert.ok(fs.existsSync(reportHtmlPath), "Report HTML must exist after restart");

    const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
    assert.strictEqual(reportData.headline.killedCount, 3);
  });

  const eventsToTest = ["queued", "try_started", "try_finished", "verdict", "pr_updated", "merged"] as const;

  for (const targetEvent of eventsToTest) {
    it(`fault injection: kill after '${targetEvent}' event and restart`, async () => {
      const faultTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `plug-fault-${targetEvent}-`));
      try {
        const nightId = "night-plug-gk";
        const reportsDir = path.join(faultTmpDir, "reports/mutation");
        fs.mkdirSync(reportsDir, { recursive: true });
        const reportFile = path.join(reportsDir, "mutation.json");

        fs.writeFileSync(
          reportFile,
          JSON.stringify({
            schemaVersion: "1",
            files: {
              "src/file1.ts": {
                mutants: [
                  {
                    id: "101",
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

        let childScript = path.resolve("test/fixtures/night-gatekeeper-child.mjs");
        if (!fs.existsSync(childScript)) {
          childScript = path.resolve("crew/test/fixtures/night-gatekeeper-child.mjs");
        }

        const child = fork(childScript, [faultTmpDir], {
          env: {
            ...process.env,
            FAKE_GK_DELAY_MS: "200",
            FAKE_VERIFIER_DELAY_MS: "200",
          },
          stdio: ["ignore", "pipe", "pipe", "ipc"],
        });

        const logPath = path.join(faultTmpDir, "runs", nightId, "log.jsonl");

        let eventFound = false;
        for (let attempts = 0; attempts < 100; attempts++) {
          await new Promise((r) => setTimeout(r, 100));
          if (fs.existsSync(logPath)) {
            try {
              const lines = fs.readFileSync(logPath, "utf-8").split("\n").filter(Boolean);
              for (const line of lines) {
                const rec = JSON.parse(line);
                if (rec.event === targetEvent) {
                  eventFound = true;
                  break;
                }
              }
            } catch {}
          }
          if (eventFound) break;
        }

        child.kill("SIGKILL");
        await new Promise((r) => child.on("exit", r));

        const store = new CheckpointStore(path.join(faultTmpDir, "runs", nightId, "store.json"));
        const runLog = new RunLog({ runsDir: path.join(faultTmpDir, "runs"), nightId });

        const writerOptions = {
          runner: {
            run: async (options: any) => {
              const prompt = options.profile?.args?.[1] || "";
              const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
              const tf = match ? match[1] : "tests/crew/file1.test.ts";
              fs.mkdirSync(path.join(faultTmpDir, path.dirname(tf)), { recursive: true });
              fs.writeFileSync(
                path.join(faultTmpDir, tf),
                "test('1', () => expect(1).toBe(1));",
                "utf-8"
              );
              return {
                exitCode: 0,
                stdout: JSON.stringify({
                  outcome: { status: "completed" },
                  exit_code: 0,
                  session_id: "ses_restart_fault",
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
          gitRunner: async () => "",
          jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
          strykerRunner: async () => ({ status: "Killed" }),
          coverageMeasurer: async () => 100,
        };

        const fakeGithub = {
          findOpenPullRequest: async () => ({ number: 300, headSha: "sha300", state: "open" }),
          createPullRequest: async () => ({ number: 300, headSha: "sha300", state: "open" }),
          getCheckStatus: async () => ({ completed: true, success: true, ci: "pass" as const, sonarGate: "OK" as const }),
          mergePullRequest: async () => true,
        };

        await runNight({
          nightId,
          cwd: faultTmpDir,
          store,
          runLog,
          scoutOptions: { mutationReportPath: reportFile, strykerRunner: async () => {} },
          writerOptions,
          verifierOptions,
          githubClient: fakeGithub,
          gatekeeperOptions: { gitRunner: async () => "", maxWaitMs: 10, pollIntervalMs: 0 },
        });

        const { buildReportData } = await import("../src/reporter.js");
        const reportData = buildReportData({ nightId, cwd: faultTmpDir, store, runLog });
        assert.strictEqual(reportData.selfCheck.rules.rule2NoKeyRepeatedOnRestart, true, `Rule 2 must pass for targetEvent ${targetEvent}`);

        const FINAL_STATES = new Set(["merged", "needs_you", "possible_bug", "pr_blocked", "skipped_cap", "accepted"]);
        for (const item of Object.values(store.getAll())) {
          assert.ok(FINAL_STATES.has(item.state), `Item ${item.key} must be in final state, was ${item.state}`);
        }
      } finally {
        fs.rmSync(faultTmpDir, { recursive: true, force: true });
      }
    });
  }
});
