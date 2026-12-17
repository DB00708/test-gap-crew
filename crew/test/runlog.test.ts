import { describe, it, beforeEach, afterEach } from "node:test";
import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { RunLog } from "../src/runlog.js";

describe("runlog", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "runlog-test-"));
  });

  afterEach(() => {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("appends records with ISO timestamp, nightId and strictly increasing seq", () => {
    const log = new RunLog({ runsDir: tmpDir, nightId: "2026-12-20" });

    const rec1 = log.append({
      agent: "scout",
      event: "queued",
      key: "k1",
      state: "queued",
    });

    const rec2 = log.append({
      agent: "writer",
      event: "try_started",
      key: "k1",
      state: "writing",
      try: 1,
    });

    assert.strictEqual(rec1.schemaVersion, 1);
    assert.strictEqual(rec1.seq, 1);
    assert.strictEqual(rec1.nightId, "2026-12-20");
    assert.ok(!Number.isNaN(Date.parse(rec1.ts)));

    assert.strictEqual(rec2.seq, 2);
    assert.strictEqual(rec2.agent, "writer");

    const records = log.readRecords();
    assert.strictEqual(records.length, 2);
    assert.deepStrictEqual(records[0], rec1);
    assert.deepStrictEqual(records[1], rec2);
  });

  it("preserves sequential numbering when reopened", () => {
    const log1 = new RunLog({ runsDir: tmpDir, nightId: "2026-12-20" });
    log1.append({ agent: "runner", event: "night_started" });
    log1.append({ agent: "scout", event: "queued", key: "k1", state: "queued" });

    const log2 = new RunLog({ runsDir: tmpDir, nightId: "2026-12-20" });
    const rec3 = log2.append({
      agent: "writer",
      event: "try_started",
      key: "k1",
      state: "writing",
    });

    assert.strictEqual(rec3.seq, 3);
    const allRecords = log2.readRecords();
    assert.strictEqual(allRecords.length, 3);
  });

  it("creates log file under runs/<nightId>/log.jsonl", () => {
    const log = new RunLog({ runsDir: tmpDir, nightId: "2026-12-21" });
    log.append({ agent: "runner", event: "night_started" });

    const expectedPath = path.join(tmpDir, "2026-12-21", "log.jsonl");
    assert.strictEqual(log.getLogFilePath(), expectedPath);
    assert.strictEqual(fs.existsSync(expectedPath), true);

    const fileContent = fs.readFileSync(expectedPath, "utf-8");
    assert.ok(fileContent.includes('"agent":"runner"'));
    assert.ok(fileContent.includes('"event":"night_started"'));
  });

  it("returns empty array when log file does not exist", () => {
    const log = new RunLog({ runsDir: tmpDir, nightId: "nonexistent" });
    assert.deepStrictEqual(log.readRecords(), []);
  });
});
