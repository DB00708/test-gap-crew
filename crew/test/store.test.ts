import { describe, it, beforeEach, afterEach } from "node:test";
import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { CheckpointStore, CheckpointRecord } from "../src/store.js";

describe("store", () => {
  let tmpDir: string;
  let storeFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "store-test-"));
    storeFile = path.join(tmpDir, "store.json");
  });

  afterEach(() => {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("saves and retrieves records", () => {
    const store = new CheckpointStore(storeFile);
    const record: CheckpointRecord = {
      key: "k1:src1:t1",
      mutantId: "k1",
      state: "writing",
      updatedAt: new Date().toISOString(),
    };

    store.set(record.key, record);
    assert.strictEqual(store.has("k1:src1:t1"), true);
    assert.deepStrictEqual(store.get("k1:src1:t1"), record);
    assert.strictEqual(store.size(), 1);
  });

  it("reopened store after process restart (simulated crash) keeps every saved key", () => {
    const store1 = new CheckpointStore(storeFile);
    const rec1: CheckpointRecord = {
      key: "mut1:hasha:hashb",
      mutantId: "mut1",
      state: "accepted",
      updatedAt: "2026-12-20T10:00:00Z",
    };
    const rec2: CheckpointRecord = {
      key: "mut2:hashc:hashd",
      mutantId: "mut2",
      state: "queued",
      updatedAt: "2026-12-20T10:05:00Z",
    };

    store1.set(rec1.key, rec1);
    store1.set(rec2.key, rec2);

    // Simulate process crash and restart by creating a new CheckpointStore instance reading the same file
    const store2 = new CheckpointStore(storeFile);
    assert.strictEqual(store2.size(), 2);
    assert.deepStrictEqual(store2.get("mut1:hasha:hashb"), rec1);
    assert.deepStrictEqual(store2.get("mut2:hashc:hashd"), rec2);
  });

  it("performs atomic write using a temporary file", () => {
    const store = new CheckpointStore(storeFile);
    store.set("key1", {
      key: "key1",
      mutantId: "m1",
      state: "in_pr",
      updatedAt: new Date().toISOString(),
    });

    assert.strictEqual(fs.existsSync(storeFile), true);
    const files = fs.readdirSync(tmpDir);
    const tmpFiles = files.filter((f: string) => f.includes(".tmp."));
    assert.strictEqual(tmpFiles.length, 0);
  });

  it("deletes records and updates disk file", () => {
    const store = new CheckpointStore(storeFile);
    store.set("k1", { key: "k1", mutantId: "m1", state: "queued", updatedAt: "now" });
    assert.strictEqual(store.has("k1"), true);

    const deleted = store.delete("k1");
    assert.strictEqual(deleted, true);
    assert.strictEqual(store.has("k1"), false);

    const storeReopened = new CheckpointStore(storeFile);
    assert.strictEqual(storeReopened.has("k1"), false);
  });

  it("getAll, keys, values return accurate representation", () => {
    const store = new CheckpointStore(storeFile);
    const r1 = { key: "k1", mutantId: "m1", state: "queued", updatedAt: "now" };
    store.set("k1", r1);
    assert.strictEqual(store.keys().length, 1);
    assert.strictEqual(store.values().length, 1);
    assert.deepStrictEqual(store.getAll()["k1"], r1);
  });
});
