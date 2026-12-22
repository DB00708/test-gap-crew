import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { buildDashboardData } from "../src/dashboard-data.js";

describe("Dashboard Data Generator", () => {
  it("builds dashboard data from night folders and optional mutation score", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dash-test-"));
    try {
      const docsDir = path.join(tmpDir, "docs");
      const nightsDir = path.join(docsDir, "nights");
      const officialDir = path.join(nightsDir, "2026-12-18-official");
      const plugDir = path.join(nightsDir, "2026-12-18-plug");
      const proofsetDir = path.join(nightsDir, "2026-12-20-proofset");

      fs.mkdirSync(officialDir, { recursive: true });
      fs.mkdirSync(plugDir, { recursive: true });
      fs.mkdirSync(proofsetDir, { recursive: true });

      // Write mock report.json for official
      fs.writeFileSync(
        path.join(officialDir, "report.json"),
        JSON.stringify({
          schemaVersion: 1,
          nightId: "2026-12-18-official",
          headline: { killedCount: 94, totalCount: 95, mergedCount: 72 },
          runFacts: { startTime: "2026-12-18T06:00:00Z", endTime: "2026-12-18T13:00:00Z", unattendedHours: 7.0 },
          fileScores: { files: [], total: { survivingMutantsWorkedOn: 95, killed: 94, merged: 72, needsYou: 1, notMerged: 22 } },
          proofSet: { enabled: false },
        })
      );

      // Write mock log.jsonl for official
      fs.writeFileSync(
        path.join(officialDir, "log.jsonl"),
        [
          JSON.stringify({ ts: "2026-12-18T06:10:00Z", event: "verdict" }),
          JSON.stringify({ ts: "2026-12-18T09:00:00Z", event: "segment_ended" }),
          JSON.stringify({ ts: "2026-12-18T09:05:00Z", event: "resumed", detail: { skippedFinal: 10 } }),
          JSON.stringify({ ts: "2026-12-18T12:00:00Z", event: "verdict" }),
        ].join("\n")
      );

      // Write mock report & log for plug
      fs.writeFileSync(
        path.join(plugDir, "report.json"),
        JSON.stringify({
          schemaVersion: 1,
          nightId: "2026-12-18-plug",
          headline: { killedCount: 24, totalCount: 24 },
          proofSet: { enabled: false },
        })
      );
      fs.writeFileSync(
        path.join(plugDir, "log.jsonl"),
        [
          JSON.stringify({ ts: "2026-12-18T04:10:00Z", event: "verdict" }),
          JSON.stringify({ ts: "2026-12-18T04:20:00Z", event: "verdict" }),
          JSON.stringify({ ts: "2026-12-18T04:25:00Z", event: "try_started" }),
          JSON.stringify({ ts: "2026-12-18T04:30:00Z", event: "resumed", detail: { skippedFinal: 2 } }),
          JSON.stringify({ ts: "2026-12-18T04:40:00Z", event: "verdict" }),
        ].join("\n")
      );

      // Write mock report for proofset
      fs.writeFileSync(
        path.join(proofsetDir, "report.json"),
        JSON.stringify({
          schemaVersion: 1,
          nightId: "2026-12-20-proofset",
          headline: { killedCount: 4, totalCount: 5 },
          proofSet: {
            enabled: true,
            caughtCount: 2,
            totalCount: 5,
            details: [
              { id: "bug1", changelog: "Fix 1", caughtByCrew: true, caughtByOriginal: true },
              { id: "bug2", changelog: "Fix 2", caughtByCrew: false, caughtByOriginal: true },
            ],
          },
        })
      );

      // Write mock mutation-score.json
      const dashDir = path.join(docsDir, "dashboard");
      fs.mkdirSync(dashDir, { recursive: true });
      fs.writeFileSync(
        path.join(dashDir, "mutation-score.json"),
        JSON.stringify({
          before: { score: 75.5, killed: 300, survived: 97, total: 397, label: "Before" },
          after: { score: 99.2, killed: 394, survived: 3, total: 397, label: "After" },
        })
      );

      const data = buildDashboardData(docsDir);

      assert.strictEqual(data.officialNightId, "2026-12-18-official");
      assert.strictEqual(data.plugNightId, "2026-12-18-plug");
      assert.strictEqual(data.latestProofSetNightId, "2026-12-20-proofset");
      assert.notStrictEqual(data.mutationScore, null);
      assert.strictEqual(data.mutationScore?.before.score, 75.5);

      const offData = data.nights["2026-12-18-official"];
      assert.strictEqual(offData.verdictTimestamps.length, 2);
      assert.strictEqual(offData.segmentEndedTimestamps.length, 1);
      assert.strictEqual(offData.resumedTimestamps.length, 1);

      const plugData = data.nights["2026-12-18-plug"];
      assert.strictEqual(plugData.plugDetails?.killTime, "2026-12-18T04:25:00Z");
      assert.strictEqual(plugData.plugDetails?.skippedFinal, 2);
      assert.strictEqual(plugData.plugDetails?.verdictsBeforeKill, 2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("handles missing mutation-score.json gracefully", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dash-test-2-"));
    try {
      const docsDir = path.join(tmpDir, "docs");
      fs.mkdirSync(docsDir, { recursive: true });

      const data = buildDashboardData(docsDir);
      assert.strictEqual(data.mutationScore, null);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
