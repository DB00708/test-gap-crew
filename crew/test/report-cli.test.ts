import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFileSync } from "child_process";
import { runReportCli } from "../src/report-cli.js";

describe("Report CLI", () => {
  it("regenerates report.json and report.html from a saved night directory", () => {
    // Create fixture dir inside process.cwd()
    const cwd = process.cwd();
    const tmpFixtureDir = fs.mkdtempSync(path.join(cwd, "test-fixture-cli-"));
    const outDir = path.join(tmpFixtureDir, "out");

    try {
      const storeData = {
        key1: {
          key: "key1",
          mutantId: "m1",
          file: "src/utils.ts",
          testFile: "test/utils.test.ts",
          state: "merged",
          verdict: { result: "accepted" },
          updatedAt: new Date().toISOString(),
        },
      };
      fs.writeFileSync(path.join(tmpFixtureDir, "store.json"), JSON.stringify(storeData), "utf-8");

      const firstLine = JSON.stringify({
        schemaVersion: 1,
        ts: "2026-01-01T00:00:00.000Z",
        nightId: "saved-night-1",
        seq: 1,
        agent: "runner",
        event: "night_started",
      });
      const logLine = JSON.stringify({
        schemaVersion: 1,
        ts: "2026-01-01T02:00:00.000Z",
        nightId: "saved-night-1",
        seq: 2,
        agent: "runner",
        event: "night_ended",
      });
      fs.writeFileSync(path.join(tmpFixtureDir, "log.jsonl"), firstLine + "\n" + logLine + "\n", "utf-8");

      const prRecords = [
        {
          schemaVersion: 1,
          file: "src/utils.ts",
          branch: "night/saved-night-1/src-utils-ts-12345678",
          prNumber: 10,
          keys: ["key1"],
          checks: { ci: "pass", sonarGate: "OK" },
          result: "merged",
        },
      ];
      fs.writeFileSync(path.join(tmpFixtureDir, "pr-records.json"), JSON.stringify(prRecords), "utf-8");

      runReportCli(tmpFixtureDir, "saved-night-1", outDir);

      const jsonPath = path.join(outDir, "report.json");
      const htmlPath = path.join(outDir, "report.html");

      assert.ok(fs.existsSync(jsonPath), "report.json must be created");
      assert.ok(fs.existsSync(htmlPath), "report.html must be created");

      const reportData = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
      assert.strictEqual(reportData.nightId, "saved-night-1");
      assert.strictEqual(reportData.headline.killedCount, 1);
      assert.strictEqual(reportData.fileScores.files[0].file, "src/utils.ts");
      // The saved log is read, not an empty log for today's date.
      assert.strictEqual(reportData.runFacts.startTime, "2026-01-01T00:00:00.000Z");
      assert.strictEqual(reportData.runFacts.unattendedHours, 2);

      const html = fs.readFileSync(htmlPath, "utf-8");
      assert.ok(html.includes("Night Shift Morning Report"));
      assert.ok(html.includes("saved-night-1"));
    } finally {
      fs.rmSync(tmpFixtureDir, { recursive: true, force: true });
    }
  });

  it("refuses outDir outside current directory", () => {
    const cwd = process.cwd();
    const tmpFixtureDir = fs.mkdtempSync(path.join(cwd, "test-fixture-refuse-"));
    const outsideDir = path.resolve(cwd, "..", "outside-out-dir");

    try {
      assert.throws(
        () => runReportCli(tmpFixtureDir, "saved-night-1", outsideDir),
        /must be inside the current directory/
      );
    } finally {
      fs.rmSync(tmpFixtureDir, { recursive: true, force: true });
    }
  });

  it("can be invoked via compiled CLI dist/src/report-cli.js", () => {
    const cwd = process.cwd();
    const cliJsPath = path.join(cwd, "dist", "src", "report-cli.js");
    if (!fs.existsSync(cliJsPath)) {
      // Will be built during npm run build
      return;
    }

    const tmpFixtureDir = fs.mkdtempSync(path.join(cwd, "test-fixture-dist-"));
    const outDir = path.join(tmpFixtureDir, "out");

    try {
      fs.writeFileSync(path.join(tmpFixtureDir, "store.json"), JSON.stringify({}), "utf-8");
      fs.writeFileSync(path.join(tmpFixtureDir, "log.jsonl"), "", "utf-8");
      fs.writeFileSync(path.join(tmpFixtureDir, "pr-records.json"), "[]", "utf-8");

      execFileSync("node", [cliJsPath, tmpFixtureDir, "night-dist", outDir], {
        cwd,
        encoding: "utf-8",
      });

      assert.ok(fs.existsSync(path.join(outDir, "report.json")));
      assert.ok(fs.existsSync(path.join(outDir, "report.html")));
    } finally {
      fs.rmSync(tmpFixtureDir, { recursive: true, force: true });
    }
  });
});
