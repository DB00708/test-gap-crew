import { test, describe, beforeEach, afterEach } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFileSync } from "child_process";
import { runProofSet, JestRunner, ProofSetResult } from "../src/proofset.js";
import { buildReportData, generateReportHtml } from "../src/reporter.js";
import { runNight } from "../src/night.js";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";
import { loadCrewConfig } from "../src/config.js";

describe("Proof set functionality", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "proofset-test-"));
    // Init git repo
    execFileSync("git", ["init"], { cwd: tmpDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: tmpDir,
      stdio: "ignore",
    });
    execFileSync("git", ["config", "user.name", "Test User"], {
      cwd: tmpDir,
      stdio: "ignore",
    });

    // Create source files
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "src", "helpers.ts"),
      "const alpha = 1;\nconst alpha2 = 1;\n",
      "utf-8"
    );

    // Create proof-set/bugs.json
    fs.mkdirSync(path.join(tmpDir, "proof-set"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "proof-set", "bugs.json"),
      JSON.stringify({
        description: "Test bugs",
        bugs: [
          {
            id: "bug-caught",
            changelog: "Fix alpha calculation",
            file: "src/helpers.ts",
            find: "const alpha = 1;",
            replace: "const alpha = 2;",
          },
          {
            id: "bug-missed",
            changelog: "Fix alpha2 calculation",
            file: "src/helpers.ts",
            find: "const alpha2 = 1;",
            replace: "const alpha2 = 3;",
          },
          {
            id: "bug-0-occurrences",
            changelog: "Missing text bug",
            file: "src/helpers.ts",
            find: "nonexistent text",
            replace: "foo",
          },
          {
            id: "bug-2-occurrences",
            changelog: "Multiple occurrences bug",
            file: "src/helpers.ts",
            find: "1;",
            replace: "99;",
          },
        ],
      }),
      "utf-8"
    );

    // Create dummy mutation.json for Scout
    const mutationDir = path.join(tmpDir, "reports", "mutation");
    fs.mkdirSync(mutationDir, { recursive: true });
    fs.writeFileSync(
      path.join(mutationDir, "mutation.json"),
      JSON.stringify({
        files: {
          "src/helpers.ts": {
            mutants: [],
          },
        },
      }),
      "utf-8"
    );

    // Initial commit
    execFileSync("git", ["add", "."], { cwd: tmpDir, stdio: "ignore" });
    execFileSync("git", ["commit", "-m", "Initial commit"], {
      cwd: tmpDir,
      stdio: "ignore",
    });
  });

  afterEach(() => {
    if (fs.existsSync(tmpDir)) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup error
      }
    }
  });

  test("a bug whose crew run fails is caught; one that passes is missed", async () => {
    const fakeRunner: JestRunner = async (cwd, args) => {
      const helperContent = fs.readFileSync(
        path.join(cwd, "src", "helpers.ts"),
        "utf-8"
      );
      if (args.includes("tests/crew")) {
        if (helperContent.includes("alpha = 2;")) {
          return { numFailedTests: 1, numTotalTests: 5 };
        }
        return { numFailedTests: 0, numTotalTests: 5 };
      }
      return { numFailedTests: 0, numTotalTests: 10 };
    };

    const result = await runProofSet({
      repoRoot: tmpDir,
      ref: "HEAD",
      runJest: fakeRunner,
    });

    assert.strictEqual(result.enabled, true);
    assert.strictEqual(result.baselineCrewPassed, true);

    const caughtBug = result.details.find((d) => d.id === "bug-caught");
    assert.ok(caughtBug);
    assert.strictEqual(caughtBug.status, "caught");
    assert.strictEqual(caughtBug.caughtByCrew, true);
    assert.strictEqual(caughtBug.failingCrewTests, 1);

    const missedBug = result.details.find((d) => d.id === "bug-missed");
    assert.ok(missedBug);
    assert.strictEqual(missedBug.status, "missed");
    assert.strictEqual(missedBug.caughtByCrew, false);

    assert.strictEqual(result.caughtCount, 1);
  });

  test("a find that occurs 0 or 2 times gives error", async () => {
    const fakeRunner: JestRunner = async () => ({
      numFailedTests: 0,
      numTotalTests: 5,
    });

    const result = await runProofSet({
      repoRoot: tmpDir,
      ref: "HEAD",
      runJest: fakeRunner,
    });

    const zeroBug = result.details.find((d) => d.id === "bug-0-occurrences");
    assert.ok(zeroBug);
    assert.strictEqual(zeroBug.status, "error");
    assert.ok(zeroBug.error?.includes("occurs 0 times"));

    const twoBug = result.details.find((d) => d.id === "bug-2-occurrences");
    assert.ok(twoBug);
    assert.strictEqual(twoBug.status, "error");
    assert.ok(twoBug.error?.includes("occurs 2 times"));
  });

  test("baseline failure marks every bug error and caughtCount 0", async () => {
    const failingBaselineRunner: JestRunner = async () => ({
      numFailedTests: 3,
      numTotalTests: 10,
    });

    const result = await runProofSet({
      repoRoot: tmpDir,
      ref: "HEAD",
      runJest: failingBaselineRunner,
    });

    assert.strictEqual(result.baselineCrewPassed, false);
    assert.strictEqual(result.caughtCount, 0);
    assert.strictEqual(result.totalCount, 4);
    for (const detail of result.details) {
      assert.strictEqual(detail.status, "error");
      assert.ok(detail.error?.includes("Baseline crew tests failed"));
    }
  });

  test("the file is restored byte for byte after each bug", async () => {
    const originalContent = fs.readFileSync(
      path.join(tmpDir, "src", "helpers.ts"),
      "utf-8"
    );

    const fakeRunner: JestRunner = async () => {
      return { numFailedTests: 0, numTotalTests: 5 };
    };

    await runProofSet({
      repoRoot: tmpDir,
      ref: "HEAD",
      runJest: fakeRunner,
    });

    const afterContent = fs.readFileSync(
      path.join(tmpDir, "src", "helpers.ts"),
      "utf-8"
    );
    assert.strictEqual(afterContent, originalContent);
  });

  test("the reporter shows enabled: true and the right counts when given a result", () => {
    const psResult: ProofSetResult = {
      enabled: true,
      ref: "HEAD",
      generatedAt: new Date().toISOString(),
      baselineCrewPassed: true,
      caughtCount: 1,
      totalCount: 2,
      caughtByOriginalCount: 1,
      details: [
        {
          id: "bug-caught",
          changelog: "Fix alpha calculation",
          file: "src/helpers.ts",
          caughtByCrew: true,
          caughtByOriginal: false,
          status: "caught",
          failingCrewTests: 1,
        },
        {
          id: "bug-missed",
          changelog: "Fix alpha2 calculation",
          file: "src/helpers.ts",
          caughtByCrew: false,
          caughtByOriginal: true,
          status: "missed",
          failingCrewTests: 0,
        },
      ],
    };

    const reportData = buildReportData({
      nightId: "night-123",
      cwd: tmpDir,
      proofSetResult: psResult,
    });

    assert.strictEqual(reportData.proofSet.enabled, true);
    assert.strictEqual(reportData.proofSet.caughtCount, 1);
    assert.strictEqual(reportData.proofSet.totalCount, 2);

    const html = generateReportHtml(reportData);
    assert.ok(html.includes("Caught 1 of 2"));
    assert.ok(html.includes("bug-caught"));
    assert.ok(html.includes("Fix alpha calculation"));
    assert.ok(html.includes("Yes"));
    assert.ok(html.includes("No"));
  });

  test("night shift runner executes proof set step and passes result to reporter", async () => {
    const config = loadCrewConfig();
    const nightId = "night-proofset-test";
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });
    const mutationReportPath = path.join(tmpDir, "reports", "mutation", "mutation.json");

    let proofSetRunCalled = false;
    const fakeRunProofSet = async (): Promise<ProofSetResult> => {
      proofSetRunCalled = true;
      return {
        enabled: true,
        ref: "origin/main",
        generatedAt: new Date().toISOString(),
        baselineCrewPassed: true,
        caughtCount: 2,
        totalCount: 3,
        caughtByOriginalCount: 1,
        details: [],
      };
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      runProofSetFn: fakeRunProofSet as any,
      scoutOptions: { mutationReportPath, strykerRunner: async () => {} },
    });

    assert.strictEqual(proofSetRunCalled, true);
    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    assert.ok(fs.existsSync(reportJsonPath));
    const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
    assert.strictEqual(reportData.proofSet.enabled, true);
    assert.strictEqual(reportData.proofSet.caughtCount, 2);
    assert.strictEqual(reportData.proofSet.totalCount, 3);
  });

  test("failure of proof set step does not fail night shift and logs error", async () => {
    const config = loadCrewConfig();
    const nightId = "night-proofset-fail-test";
    const runsDir = path.join(tmpDir, "runs");
    const nightDir = path.join(runsDir, nightId);
    fs.mkdirSync(nightDir, { recursive: true });

    const store = new CheckpointStore(path.join(nightDir, "store.json"));
    const runLog = new RunLog({ runsDir, nightId });
    const mutationReportPath = path.join(tmpDir, "reports", "mutation", "mutation.json");

    const failingRunProofSet = async (): Promise<ProofSetResult> => {
      throw new Error("Simulated proof set runner crash");
    };

    await runNight({
      nightId,
      cwd: tmpDir,
      config,
      store,
      runLog,
      runProofSetFn: failingRunProofSet as any,
      scoutOptions: { mutationReportPath, strykerRunner: async () => {} },
    });

    const records = runLog.readRecords();
    const failRecord = records.find((r) => r.event === "proof_set_failed");
    assert.ok(failRecord);
    assert.ok((failRecord.detail?.error as string).includes("Simulated proof set runner crash"));

    const reportJsonPath = path.join(tmpDir, "reports", nightId, "report.json");
    assert.ok(fs.existsSync(reportJsonPath));
    const reportData = JSON.parse(fs.readFileSync(reportJsonPath, "utf-8"));
    assert.strictEqual(reportData.proofSet.enabled, false);
    assert.ok(reportData.proofSet.error?.includes("Simulated proof set runner crash"));
  });
});
