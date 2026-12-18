import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { runNight } from "../src/night.js";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";
import { loadCrewConfig } from "../src/config.js";

// Fake GitHub PR memory: once a PR is created for a branch, findOpenPullRequest returns it,
// like the real API. The Gatekeeper re-reads the PR before it merges.
const fakeOpenPrs = new Map<string, any>();
function rememberPr<T>(branch: string, pr: T): T {
  fakeOpenPrs.set(branch, pr);
  return pr;
}
const findFakePr = async (branch: string) => fakeOpenPrs.get(branch) ?? null;

describe("Night Runner (Omega Durable Task Loop)", () => {
  let tmpDir: string;

  beforeEach(() => {
    fakeOpenPrs.clear();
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
          const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
          const tf = match ? match[1] : "tests/crew/file1.test.ts";
          fs.mkdirSync(path.join(tmpDir, path.dirname(tf)), { recursive: true });
          if (prompt.includes("src/file1.ts")) {
            fs.writeFileSync(
              path.join(tmpDir, tf),
              "test('1', () => expect(1).toBe(1));",
              "utf-8"
            );
          } else if (prompt.includes("src/file2.ts")) {
            fs.writeFileSync(
              path.join(tmpDir, tf),
              "test('2', () => expect(2).toBe(2));",
              "utf-8"
            );
          } else if (prompt.includes("src/file3.ts")) {
            fs.writeFileSync(
              path.join(tmpDir, tf),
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
      gitRunner: async () => "",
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

  it("ends with a merged PR and a written report with fake Scout, Tirion, Verifier and GitHub client", async () => {
    const config = loadCrewConfig({ CREW_MAX_TRIES: "1" });
    const nightId = "night-full-flow";

    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    const writerOptions = {
      runner: {
        run: async (options: any) => {
          const prompt = options.profile?.args?.[1] || "";
          const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
          const tf = match ? match[1] : "tests/crew/file1.test.ts";
          fs.mkdirSync(path.join(tmpDir, path.dirname(tf)), { recursive: true });
          fs.writeFileSync(
            path.join(tmpDir, tf),
            "test('1', () => expect(1).toBe(1));",
            "utf-8"
          );
          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_full_flow",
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

    const prsCreated: any[] = [];
    const prsMerged: number[] = [];

    const fakeGithub = {
      findOpenPullRequest: findFakePr,
      createPullRequest: async (branch: string, title: string, body: string) => {
        prsCreated.push({ branch, title, body });
        return rememberPr(branch, { number: 101, headSha: "sha101", state: "open" });
      },
      getCheckStatus: async () => ({
        completed: true,
        success: true,
        ci: "pass" as const,
        sonarGate: "OK" as const,
      }),
      mergePullRequest: async (num: number) => {
        prsMerged.push(num);
        return true;
      },
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
      githubClient: fakeGithub,
      gatekeeperOptions: { gitRunner: async () => "" },
    });

    const storeItems = Object.values(store.getAll());
    assert.strictEqual(storeItems.length, 1);
    assert.strictEqual(storeItems[0]?.state, "merged");
    assert.strictEqual(prsCreated.length, 1);
    assert.deepStrictEqual(prsMerged, [101]);

    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    const reportHtmlPath = path.join(tmpDir, "reports", nightId, "report.html");
    assert.ok(fs.existsSync(reportJsonPath), "Report JSON must exist");
    assert.ok(fs.existsSync(reportHtmlPath), "Report HTML must exist");

    const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
    assert.strictEqual(reportData.headline.killedCount, 1);
    assert.strictEqual(reportData.headline.isPartial, false);
  });

  it("skips Gatekeeper when GitHub token/repo is missing, logs blocked event, and writes report", async () => {
    const config = loadCrewConfig({ GITHUB_TOKEN: "", GITHUB_REPOSITORY: "" });
    delete (config as any).githubToken;
    delete (config as any).githubRepository;

    const nightId = "night-no-github";
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    const writerOptions = {
      runner: {
        run: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({
            outcome: { status: "completed" },
            exit_code: 0,
            session_id: "ses_no_gh",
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

    const records = runLog.readRecords();
    const gkBlockedRecord = records.find(
      (r) => r.agent === "gatekeeper" && r.event === "blocked"
    );
    assert.ok(gkBlockedRecord, "Should log a blocked record for gatekeeper when missing GitHub token/repo");

    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    assert.ok(fs.existsSync(reportJsonPath), "Report should still be written");
  });

  it("redacts secret GITHUB_TOKEN in log.jsonl", async () => {
    const secretToken = "secret_token_1234";
    const config = loadCrewConfig({ GITHUB_TOKEN: secretToken, GITHUB_REPOSITORY: "owner/repo" });
    const nightId = "night-redact-test";
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify({ schemaVersion: "1", files: {} }), "utf-8");

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      githubClient: {
        findOpenPullRequest: findFakePr,
        createPullRequest: async (branch: string) => rememberPr(branch, { number: 1, headSha: "sha1", state: "open" }),
        getCheckStatus: async () => ({ completed: true, success: true, ci: "pass", sonarGate: "OK" }),
        mergePullRequest: async () => true,
      },
      gatekeeperOptions: { gitRunner: async () => "" },
    });

    const logPath = path.join(nightDir, "log.jsonl");
    assert.ok(fs.existsSync(logPath), "log.jsonl must exist");
    const logContent = fs.readFileSync(logPath, "utf-8");
    assert.ok(!logContent.includes(secretToken), "log.jsonl must not contain secret token");
    assert.ok(logContent.includes("[redacted]"), "log.jsonl must contain [redacted]");
  });

  it("stores file and testFile on accepted record and passes correct test file and branch name to git runner", async () => {
    const config = loadCrewConfig({ GITHUB_TOKEN: "token", GITHUB_REPOSITORY: "owner/repo" });
    const nightId = "night-accepted-file-test";
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    const gitCalls: Array<{ args: string[]; env?: Record<string, string> }> = [];
    const gitRunner = async (args: string[], env?: Record<string, string>) => {
      gitCalls.push({ args, env });
      return "";
    };

    const writerOptions = {
      runner: {
        run: async (options: any) => {
          const prompt = options.profile?.args?.[1] || "";
          const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
          const tf = match ? match[1] : "tests/crew/file1.test.ts";
          fs.mkdirSync(path.join(tmpDir, path.dirname(tf)), { recursive: true });
          fs.writeFileSync(
            path.join(tmpDir, tf),
            "test('1', () => expect(1).toBe(1));",
            "utf-8"
          );
          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_accepted_test",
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

    const fakeGithub = {
      findOpenPullRequest: findFakePr,
      createPullRequest: async (branch: string) => rememberPr(branch, { number: 200, headSha: "sha200", state: "open" }),
      getCheckStatus: async () => ({ completed: true, success: true, ci: "pass" as const, sonarGate: "OK" as const }),
      mergePullRequest: async () => true,
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
      githubClient: fakeGithub,
      gatekeeperOptions: { gitRunner },
    });

    const storeItems = Object.values(store.getAll());
    assert.strictEqual(storeItems.length, 1);
    const item = storeItems[0];
    assert.strictEqual(item?.file, "src/file1.ts");
    const testFileStr = String(item?.testFile || "");
    assert.ok(testFileStr.startsWith("tests/crew/file1."), "testFile starts with stem");
    assert.ok(testFileStr.endsWith(".test.ts"), "testFile ends with .test.ts");

    const addCall = gitCalls.find((c) => c.args[0] === "add");
    assert.ok(addCall, "git add must be called");
    assert.strictEqual(addCall!.args[1], testFileStr);

    const checkoutCall = gitCalls.find((c) => c.args[0] === "checkout" && c.args[1] === "-B");
    assert.ok(checkoutCall, "git checkout -B must be called");
    assert.strictEqual(checkoutCall!.args[2], "night/night-accepted-file-test/src-file1-ts");
    assert.ok(!checkoutCall!.args[2].includes("unknown"));
  });

  it("with CREW_STOP_AFTER_MINUTES and a fake clock, segment 1 stops after 2 of 5 keys and exits 0; segment 2 finishes other 3 keys; Scout ran once; no key written twice", async () => {
    const nightId = "night-segment-test";
    const config = loadCrewConfig({ CREW_STOP_AFTER_MINUTES: "10" });

    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });
    const journalStore = new (await import("@future-agi/omega-core")).FileOmegaDurableTaskJournalStore(path.join(nightDir, "omega-journal.json"));

    for (let i = 1; i <= 5; i++) {
      fs.writeFileSync(path.join(tmpDir, `src/file${i}.ts`), `export const x${i} = ${i};`);
    }

    const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });

    const filesObj: Record<string, any> = {};
    for (let i = 1; i <= 5; i++) {
      filesObj[`src/file${i}.ts`] = {
        mutants: [
          {
            id: `${i}`,
            mutatorName: "EqualityOperator",
            replacement: "===",
            location: { start: { line: 10, column: 1 }, end: { line: 10, column: 5 } },
            status: "Survived",
          },
        ],
      };
    }

    fs.writeFileSync(
      reportPath,
      JSON.stringify({ schemaVersion: "1", files: filesObj }),
      "utf-8"
    );

    let scoutCalls = 0;
    const scoutOptions = {
      mutationReportPath: reportPath,
      strykerRunner: async () => { scoutCalls++; },
    };

    let currentTime = 1000;
    const now = () => currentTime;

    const writtenKeys: string[] = [];
    const writerOptions = {
      runner: {
        run: async (options: any) => {
          const prompt = options.profile?.args?.[1] || "";
          const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
          const targetTf = match ? match[1] : null;
          for (let i = 1; i <= 5; i++) {
            if (prompt.includes(`src/file${i}.ts`)) {
              writtenKeys.push(`file${i}`);
              const tf = targetTf || `tests/crew/file${i}.test.ts`;
              fs.mkdirSync(path.join(tmpDir, path.dirname(tf)), { recursive: true });
              fs.writeFileSync(
                path.join(tmpDir, tf),
                "test('1', () => expect(1).toBe(1));",
                "utf-8"
              );
            }
          }
          if (writtenKeys.length === 2) {
            currentTime += 15 * 60 * 1000;
          }
          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_segmented",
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
      findOpenPullRequest: findFakePr,
      createPullRequest: async (branch: string) => rememberPr(branch, { number: 100, headSha: "sha100", state: "open" }),
      getCheckStatus: async () => ({ completed: true, success: true, ci: "pass" as const, sonarGate: "OK" as const }),
      mergePullRequest: async () => true,
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      journalStore,
      scoutOptions,
      writerOptions,
      verifierOptions,
      githubClient: fakeGithub,
      gatekeeperOptions: { gitRunner: async () => "" },
      now,
    });

    assert.strictEqual(writtenKeys.length, 2, "Segment 1 should process only 2 keys before deadline");

    const logRecordsSeg1 = runLog.readRecords();
    const seg1Ended = logRecordsSeg1.find((r) => r.event === "segment_ended");
    assert.ok(seg1Ended, "Segment 1 should log segment_ended event");
    assert.strictEqual(seg1Ended!.detail?.reason, "deadline");

    const seg1Report = JSON.parse(fs.readFileSync(path.join(tmpDir, "reports", nightId, "report.json"), "utf-8"));
    assert.strictEqual(seg1Report.headline.isPartial, true, "Segment 1 report must be partial");

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      journalStore,
      scoutOptions,
      writerOptions,
      verifierOptions,
      githubClient: fakeGithub,
      gatekeeperOptions: { gitRunner: async () => "" },
      now,
    });

    assert.strictEqual(writtenKeys.length, 5, "Segment 2 should finish remaining 3 keys (5 total)");

    const uniqueWritten = new Set(writtenKeys);
    assert.strictEqual(uniqueWritten.size, 5, "No key should be written twice");
    assert.strictEqual(scoutCalls, 1, "Fake Scout should run only once (replayed from journal)");

    const finalStoreItems = Object.values(store.getAll());
    assert.strictEqual(finalStoreItems.length, 5);
    for (const item of finalStoreItems) {
      assert.strictEqual(item.state, "merged");
    }
  });

  it("a Gatekeeper failure gives a pr_blocked record in log.jsonl and in report.json", async () => {
    const nightId = "night-gk-failure";
    const config = loadCrewConfig({ GITHUB_TOKEN: "token", GITHUB_REPOSITORY: "owner/repo" });

    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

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

    const writerOptions = {
      runner: {
        run: async (options: any) => {
          const prompt = options.profile?.args?.[1] || "";
          const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
          const tf = match ? match[1] : "tests/crew/file1.test.ts";
          fs.mkdirSync(path.join(tmpDir, path.dirname(tf)), { recursive: true });
          fs.writeFileSync(
            path.join(tmpDir, tf),
            "test('1', () => expect(1).toBe(1));",
            "utf-8"
          );
          return {
            exitCode: 0,
            stdout: JSON.stringify({
              outcome: { status: "completed" },
              exit_code: 0,
              session_id: "ses_gk_fail",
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

    const failingGithub = {
      findOpenPullRequest: async () => null,
      createPullRequest: async () => {
        throw new Error("GitHub API error: rate limit 403 exceeded");
      },
      getCheckStatus: async () => ({ completed: true, success: true, ci: "pass" as const, sonarGate: "OK" as const }),
      mergePullRequest: async () => true,
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
      verifierOptions,
      githubClient: failingGithub,
      gatekeeperOptions: { gitRunner: async () => "" },
    });

    const records = runLog.readRecords();
    const prBlockedRecord = records.find(
      (r) => r.agent === "gatekeeper" && r.event === "blocked" && r.state === "pr_blocked"
    );
    assert.ok(prBlockedRecord, "log.jsonl must contain a pr_blocked record for Gatekeeper failure");
    assert.ok(
      String(prBlockedRecord!.detail?.message || "").includes("GitHub API error"),
      "pr_blocked record detail message should explain failure"
    );

    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    assert.ok(fs.existsSync(reportJsonPath), "report.json must exist");
    const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
    assert.ok(
      reportData.honestFailures.blockedPrs.length > 0,
      "report.json must show blocked PR in honestFailures"
    );
    assert.strictEqual(reportData.honestFailures.blockedPrs[0].file, "src/file1.ts");

    const storeItems = Object.values(store.getAll());
    assert.strictEqual(storeItems[0]?.state, "pr_blocked");
  });

  it("writes report and exits with error when fake Stryker throws", async () => {
    const nightId = "scout-failure-test";
    const config = loadCrewConfig();
    const reportsDir = path.join(tmpDir, "reports/mutation");
    fs.mkdirSync(reportsDir, { recursive: true });
    const reportPath = path.join(reportsDir, "mutation.json");
    fs.writeFileSync(
      reportPath,
      JSON.stringify({ schemaVersion: "1", files: {} }),
      "utf-8"
    );

    const oldExitCode = process.exitCode;
    try {
      await assert.rejects(async () => {
        await runNight({
          nightId,
          cwd: tmpDir,
          config,
          scoutOptions: {
            mutationReportPath: reportPath,
            strykerRunner: async () => {
              throw new Error("Stryker runner crashed with error details");
            },
          },
        });
      }, /Scout step failed|Scout failed/);

      assert.strictEqual(process.exitCode, 1);

      const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
      assert.ok(fs.existsSync(reportJsonPath), "report.json must be written on scout failure");
      const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
      assert.ok(reportData.honestFailures.scoutFailed, "report must indicate scout failure");
      assert.ok(
        reportData.honestFailures.scoutError.includes("Stryker runner crashed"),
        "report must name the scout failure error"
      );

      const runLog = new RunLog({ runsDir: path.join(tmpDir, "runs"), nightId });
      const records = runLog.readRecords();
      const runnerRecord = records.find(
        (r) => r.agent === "runner" && r.event === "blocked" && r.detail?.reason === "scout_failed"
      );
      assert.ok(runnerRecord, "runlog must contain a runner blocked record with reason scout_failed");
    } finally {
      process.exitCode = oldExitCode;
    }
  });

  it("starts a new epoch epoch-scout-retry-1 when epoch-scout failed and does not throw conflict", async () => {
    const nightId = "scout-retry-test";
    const config = loadCrewConfig();
    const nightDir = path.join(tmpDir, "runs", nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const journalPath = path.join(nightDir, "omega-journal.json");
    const FileOmegaDurableTaskJournalStore = (
      await import("@future-agi/omega-core")
    ).FileOmegaDurableTaskJournalStore;
    const journalStore = new FileOmegaDurableTaskJournalStore(journalPath);

    await journalStore.save({
      taskId: `night-${nightId}`,
      epochId: "epoch-scout",
      stepId: "scout",
      idempotencyKey: `night-${nightId}:epoch-scout:scout`,
      stepKind: "activity",
      status: "failed",
      error: "Stryker previous crash",
    });

    const reportsDir = path.join(tmpDir, "reports/mutation");
    fs.mkdirSync(reportsDir, { recursive: true });
    const reportPath = path.join(reportsDir, "mutation.json");
    fs.writeFileSync(
      reportPath,
      JSON.stringify({ schemaVersion: "1", files: {} }),
      "utf-8"
    );

    let strykerRan = false;
    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      journalStore,
      scoutOptions: {
        mutationReportPath: reportPath,
        strykerRunner: async () => {
          strykerRan = true;
        },
      },
      gatekeeperOptions: { gitRunner: async () => "" },
    });

    assert.ok(strykerRan, "Stryker runner must run in retry epoch");
    const records = await journalStore.list({ taskId: `night-${nightId}`, stepId: "scout" });
    const retryRecord = records.find((r) => r.epochId === "epoch-scout-retry-1");
    assert.ok(retryRecord, "epoch-scout-retry-1 record must exist in journal");
    assert.strictEqual(retryRecord.status, "succeeded");
  });

  it("does not run Stryker again after retry limit is exceeded", async () => {
    const nightId = "scout-max-retries-test";
    const config = loadCrewConfig();
    const nightDir = path.join(tmpDir, "runs", nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const journalPath = path.join(nightDir, "omega-journal.json");
    const FileOmegaDurableTaskJournalStore = (
      await import("@future-agi/omega-core")
    ).FileOmegaDurableTaskJournalStore;
    const journalStore = new FileOmegaDurableTaskJournalStore(journalPath);

    await journalStore.save({
      taskId: `night-${nightId}`,
      epochId: "epoch-scout",
      stepId: "scout",
      idempotencyKey: `night-${nightId}:epoch-scout:scout`,
      stepKind: "activity",
      status: "failed",
      error: "Initial crash",
    });
    await journalStore.save({
      taskId: `night-${nightId}`,
      epochId: "epoch-scout-retry-1",
      stepId: "scout",
      idempotencyKey: `night-${nightId}:epoch-scout-retry-1:scout`,
      stepKind: "activity",
      status: "failed",
      error: "Retry 1 crash",
    });

    let strykerRan = false;
    const oldExitCode = process.exitCode;
    try {
      await assert.rejects(async () => {
        await runNight({
          nightId,
          cwd: tmpDir,
          config,
          journalStore,
          scoutOptions: {
            strykerRunner: async () => {
              strykerRan = true;
            },
          },
        });
      }, /Scout failed/);

      assert.strictEqual(strykerRan, false, "Stryker must not run after retry limit is exceeded");
      assert.strictEqual(process.exitCode, 1);
    } finally {
      process.exitCode = oldExitCode;
    }
  });

  it("Three keys in a row fail with a 429 error: the night stops writing, the rest are skipped_cap, the report says why", async () => {
    const nightId = "night-429-test";
    const config = loadCrewConfig();
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });

    const filesObj: Record<string, any> = {};
    for (let i = 1; i <= 5; i++) {
      filesObj[`src/file${i}.ts`] = {
        mutants: [
          {
            id: `${i}`,
            mutatorName: "EqualityOperator",
            replacement: "===",
            location: { start: { line: 10, column: 1 }, end: { line: 10, column: 5 } },
            status: "Survived",
          },
        ],
      };
    }
    fs.writeFileSync(reportPath, JSON.stringify({ schemaVersion: "1", files: filesObj }), "utf-8");

    let writerCalls = 0;
    const writerOptions = {
      runner: {
        run: async (options: any) => {
          writerCalls++;
          return {
            exitCode: 1,
            stdout: JSON.stringify({
              outcome: { status: "failed" },
              exit_code: 1,
              exit_classification: "failed",
              final_text: "429 Too Many Requests: Rate limit exceeded or quota exhausted",
            }),
            stderr: "429 Too Many Requests",
            timedOut: false,
            status: "failed",
          };
        },
      } as any,
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
      writerOptions,
    });

    const records = runLog.readRecords();
    const blockedRecord = records.find((r) => r.agent === "runner" && r.event === "blocked");
    assert.ok(blockedRecord, "Runner must log blocked event");
    assert.strictEqual(blockedRecord!.detail?.reason, "model_unavailable");

    const storeValues = Object.values(store.getAll());
    const skippedCapItems = storeValues.filter((r) => r.state === "skipped_cap");
    assert.ok(skippedCapItems.length >= 2, "Remaining keys must be marked skipped_cap");

    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    assert.ok(fs.existsSync(reportJsonPath));
    const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
    assert.strictEqual(reportData.honestFailures.modelUnavailable, true);
  });

  it("A $1 cost cap: once the logged cost passes $1, the remaining keys are skipped_cap", async () => {
    const nightId = "night-cost-1usd-test";
    const config = loadCrewConfig({ CREW_COST_CAP_USD: "1.0" });
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });

    runLog.append({
      agent: "writer",
      event: "try_finished",
      key: "key0",
      costUsd: 1.50,
    });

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

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
    });

    const storeValues = Object.values(store.getAll());
    assert.strictEqual(storeValues.length, 1);
    assert.strictEqual(storeValues[0].state, "skipped_cap");
  });
});
