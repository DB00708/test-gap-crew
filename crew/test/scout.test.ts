import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { runScout, getSonarUncoveredFiles } from "../src/scout.js";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";
import { loadCrewConfig } from "../src/config.js";

describe("Scout Agent", () => {
  let tmpDir: string;
  let reportPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "scout-test-"));
    const reportsDir = path.join(tmpDir, "reports/mutation");
    fs.mkdirSync(reportsDir, { recursive: true });
    reportPath = path.join(reportsDir, "mutation.json");

    // Write a mock mutation.json report
    const reportData = {
      schemaVersion: "1",
      files: {
        "src/range.ts": {
          language: "typescript",
          mutants: [
            {
              id: "412",
              mutatorName: "EqualityOperator",
              replacement: "<=",
              location: {
                start: { line: 14, column: 36 },
                end: { line: 14, column: 47 },
              },
              status: "Survived",
            },
            {
              id: "413",
              mutatorName: "ArithmeticOperator",
              replacement: "-",
              location: {
                start: { line: 20, column: 10 },
                end: { line: 20, column: 11 },
              },
              status: "Killed", // Should be ignored
            },
          ],
        },
        "src/utils.ts": {
          language: "typescript",
          mutants: [
            {
              id: "501",
              mutatorName: "ConditionalExpression",
              replacement: "true",
              location: {
                start: { line: 5, column: 8 },
                end: { line: 5, column: 18 },
              },
              status: "NoCoverage",
            },
          ],
        },
      },
    };

    fs.writeFileSync(reportPath, JSON.stringify(reportData), "utf-8");

    // Create fake source files in tmpDir
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "src/range.ts"),
      "export function inRange() {}",
      "utf-8"
    );
    fs.writeFileSync(
      path.join(tmpDir, "src/utils.ts"),
      "export function util() {}",
      "utf-8"
    );
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.SONAR_TOKEN;
    delete process.env.SONAR_PROJECT_KEY;
  });

  it("builds correct queue items and keys from mutation.json", async () => {
    const items = await runScout({
      cwd: tmpDir,
      mutationReportPath: reportPath,
      strykerRunner: async () => {}, // Fake Stryker runner
    });

    assert.strictEqual(items.length, 2);

    const rangeItem = items.find((i) => i.file === "src/range.ts");
    assert.ok(rangeItem);
    assert.strictEqual(rangeItem!.mutantId.length, 12);
    assert.strictEqual(rangeItem!.strykerId, "412");
    assert.strictEqual(rangeItem!.line, 14);
    assert.strictEqual(rangeItem!.mutator, "EqualityOperator");
    assert.strictEqual(rangeItem!.replacement, "<=");
    assert.strictEqual(rangeItem!.status, "Survived");
    assert.ok(rangeItem!.testFile.startsWith("tests/crew/range."), "testFile starts with stem");
    assert.ok(rangeItem!.testFile.endsWith(".test.ts"), "testFile ends with .test.ts");

    const utilsItem = items.find((i) => i.file === "src/utils.ts");
    assert.ok(utilsItem);
    assert.strictEqual(utilsItem!.strykerId, "501");
    assert.strictEqual(utilsItem!.status, "NoCoverage");
  });

  it("skips keys already in a final state in the store", async () => {
    const storePath = path.join(tmpDir, "store.json");
    const store = new CheckpointStore(storePath);

    // Pre-run scout to get key
    const firstRun = await runScout({
      cwd: tmpDir,
      mutationReportPath: reportPath,
      strykerRunner: async () => {},
    });

    assert.strictEqual(firstRun.length, 2);

    // Mark range.ts key as accepted (final state)
    const rangeItem = firstRun.find((i) => i.file === "src/range.ts")!;
    store.set(rangeItem.key, {
      key: rangeItem.key,
      mutantId: rangeItem.mutantId,
      state: "accepted",
      updatedAt: new Date().toISOString(),
    });

    const secondRun = await runScout({
      cwd: tmpDir,
      store,
      mutationReportPath: reportPath,
      strykerRunner: async () => {},
    });

    assert.strictEqual(secondRun.length, 1);
    assert.strictEqual(secondRun[0].file, "src/utils.ts");
  });

  it("falls back to all mutated files and logs sonar_unavailable when SonarQube is not configured", async () => {
    const runsDir = path.join(tmpDir, "runs");
    const runLog = new RunLog({ runsDir, nightId: "test-sonar" });

    let strykerFilesArg: string[] | undefined;
    const items = await runScout({
      cwd: tmpDir,
      runLog,
      mutationReportPath: reportPath,
      strykerRunner: async (files) => {
        strykerFilesArg = files;
      },
    });

    assert.strictEqual(items.length, 2);
    assert.deepStrictEqual(strykerFilesArg, []);

    const records = runLog.readRecords();
    const sonarRecord = records.find(
      (r) => r.agent === "scout" && r.event === "blocked"
    );
    assert.ok(sonarRecord);
    assert.strictEqual(sonarRecord!.detail?.reason, "sonar_unavailable");
  });

  it("fetches uncovered files from SonarQube web API when credentials are set", async () => {
    const fakeFetch = async (url: string) => {
      assert.ok(url.includes("api/measures/component_tree"));
      return {
        ok: true,
        json: async () => ({
          components: [
            {
              key: "proj:src/range.ts",
              path: "src/range.ts",
              measures: [{ metric: "uncovered_lines", value: "5" }],
            },
            {
              key: "proj:src/covered.ts",
              path: "src/covered.ts",
              measures: [{ metric: "uncovered_lines", value: "0" }],
            },
          ],
        }),
      };
    };

    const files = await getSonarUncoveredFiles(
      "https://sonarcloud.io",
      "my-project",
      "mock-token",
      fakeFetch as any
    );

    assert.deepStrictEqual(files, ["src/range.ts"]);
  });

  it("reads files to scout from CREW_SCOUT_FILES environment variable when options.files is not set", async () => {
    process.env.CREW_SCOUT_FILES = "src/range.ts,src/utils.ts";
    let strykerFiles: string[] | undefined;

    const items = await runScout({
      cwd: tmpDir,
      mutationReportPath: reportPath,
      strykerRunner: async (files) => {
        strykerFiles = files;
      },
    });

    delete process.env.CREW_SCOUT_FILES;
    assert.deepStrictEqual(strykerFiles, ["src/range.ts", "src/utils.ts"]);
    assert.strictEqual(items.length, 2);
  });

  it("filters Sonar files to keep only colord files, most uncovered lines first", async () => {
    const fakeFetch = async (url: string) => {
      return {
        ok: true,
        json: async () => ({
          components: [
            { path: "crew/src/night.ts", measures: [{ metric: "uncovered_lines", value: "20" }] },
            { path: "tests/foo.test.ts", measures: [{ metric: "uncovered_lines", value: "15" }] },
            { path: "src/index.ts", measures: [{ metric: "uncovered_lines", value: "10" }] },
            { path: "src/colorModels/hsl.ts", measures: [{ metric: "uncovered_lines", value: "3" }] },
            { path: "src/plugins/lab.ts", measures: [{ metric: "uncovered_lines", value: "8" }] },
          ],
        }),
      };
    };

    const files = await getSonarUncoveredFiles(
      "https://sonarcloud.io",
      "my-project",
      "mock-token",
      fakeFetch as any,
      tmpDir
    );

    assert.deepStrictEqual(files, ["src/plugins/lab.ts", "src/colorModels/hsl.ts"]);
  });

  it("pages through Sonar API when total > ps", async () => {
    let callCount = 0;
    const fakeFetch = async (url: string) => {
      callCount++;
      if (url.includes("p=1")) {
        return {
          ok: true,
          json: async () => ({
            paging: { total: 501, pageIndex: 1, pageSize: 500 },
            components: [
              { path: "src/plugins/lab.ts", measures: [{ metric: "uncovered_lines", value: "8" }] },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          paging: { total: 501, pageIndex: 2, pageSize: 500 },
          components: [
            { path: "src/colorModels/hsl.ts", measures: [{ metric: "uncovered_lines", value: "3" }] },
          ],
        }),
      };
    };

    const files = await getSonarUncoveredFiles(
      "https://sonarcloud.io",
      "my-project",
      "mock-token",
      fakeFetch as any,
      tmpDir,
      5
    );

    assert.strictEqual(callCount, 2);
    assert.deepStrictEqual(files, ["src/plugins/lab.ts", "src/colorModels/hsl.ts"]);
  });

  it("logs sonar_no_gaps and passes no mutate files when Sonar returns only crew files", async () => {
    const runsDir = path.join(tmpDir, "runs");
    const runLog = new RunLog({ runsDir, nightId: "test-sonar-no-gaps" });

    process.env.SONAR_TOKEN = "mock-token";
    process.env.SONAR_PROJECT_KEY = "mock-key";

    let strykerFilesArg: string[] | undefined;
    const fakeFetch = async () => ({
      ok: true,
      json: async () => ({
        components: [
          { path: "crew/src/night.ts", measures: [{ metric: "uncovered_lines", value: "10" }] },
        ],
      }),
    });

    await runScout({
      cwd: tmpDir,
      runLog,
      mutationReportPath: reportPath,
      fetchFn: fakeFetch as any,
      strykerRunner: async (files) => {
        strykerFilesArg = files;
      },
    });

    assert.deepStrictEqual(strykerFilesArg, []);

    const records = runLog.readRecords();
    const sonarRecord = records.find(
      (r) => r.agent === "scout" && r.event === "blocked"
    );
    assert.ok(sonarRecord);
    assert.strictEqual(sonarRecord!.detail?.reason, "sonar_no_gaps");
  });

  it("respects CREW_SCOUT_MAX_FILES limit", async () => {
    const fakeFetch = async () => ({
      ok: true,
      json: async () => ({
        components: [
          { path: "src/colorModels/hsl.ts", measures: [{ metric: "uncovered_lines", value: "3" }] },
          { path: "src/plugins/lab.ts", measures: [{ metric: "uncovered_lines", value: "8" }] },
        ],
      }),
    });

    const files = await getSonarUncoveredFiles(
      "https://sonarcloud.io",
      "my-project",
      "mock-token",
      fakeFetch as any,
      tmpDir,
      1
    );

    assert.deepStrictEqual(files, ["src/plugins/lab.ts"]);
  });

  it("The same key queued twice: processed once", async () => {
    const dupReportPath = path.join(tmpDir, "reports/mutation/dup-mutation.json");
    fs.mkdirSync(path.dirname(dupReportPath), { recursive: true });
    fs.writeFileSync(
      dupReportPath,
      JSON.stringify({
        schemaVersion: "1",
        files: {
          "src/utils.ts": {
            mutants: [
              {
                id: "501",
                mutatorName: "EqualityOperator",
                replacement: "===",
                location: { start: { line: 10, column: 1 }, end: { line: 10, column: 5 } },
                status: "Survived",
              },
              {
                id: "501",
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

    const items = await runScout({
      cwd: tmpDir,
      mutationReportPath: dupReportPath,
      strykerRunner: async () => {},
    });

    assert.strictEqual(items.length, 1);
  });

  it("The Sonar API returns 500: the Scout logs sonar_unavailable and falls back", async () => {
    const runsDir = path.join(tmpDir, "runs");
    const runLog = new RunLog({ runsDir, nightId: "test-sonar-500" });

    process.env.SONAR_TOKEN = "mock-token";
    process.env.SONAR_PROJECT_KEY = "mock-key";

    const fakeFetch500 = async () => ({
      ok: false,
      status: 500,
    });

    let strykerFilesArg: string[] | undefined;
    const items = await runScout({
      cwd: tmpDir,
      runLog,
      mutationReportPath: reportPath,
      fetchFn: fakeFetch500 as any,
      strykerRunner: async (files) => {
        strykerFilesArg = files;
      },
    });

    delete process.env.SONAR_TOKEN;
    delete process.env.SONAR_PROJECT_KEY;

    assert.strictEqual(items.length, 2);
    assert.deepStrictEqual(strykerFilesArg, []);

    const records = runLog.readRecords();
    const sonarRecord = records.find((r) => r.agent === "scout" && r.event === "blocked");
    assert.ok(sonarRecord);
    assert.strictEqual(sonarRecord!.detail?.reason, "sonar_unavailable");
  });
});
