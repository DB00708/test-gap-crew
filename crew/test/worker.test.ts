import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import { fork } from "node:child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { loadCrewConfig } from "../src/config.js";
import { RunLog } from "../src/runlog.js";
import { CheckpointStore } from "../src/store.js";
import { QueueItem } from "../src/writer.js";
import { CrewWorker } from "../src/worker.js";

describe("CrewWorker with fake-tirion", () => {
  let tmpDir: string;
  let fakeTirionPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "worker-test-"));
    fakeTirionPath = path.resolve("test/fixtures/fake-tirion.mjs");
    if (!fs.existsSync(fakeTirionPath)) {
      fakeTirionPath = path.resolve("crew/test/fixtures/fake-tirion.mjs");
    }
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.FAKE_TIRION_BEHAVIOR;
    delete process.env.FAKE_TIRION_DELAY_MS;
  });

  function createQueueItems(count = 3): QueueItem[] {
    const items: QueueItem[] = [];
    for (let i = 1; i <= count; i++) {
      items.push({
        schemaVersion: 1,
        key: `key${i}:srchash${i}:testhash${i}`,
        mutantId: `mutant${i}`,
        strykerId: `${i}`,
        file: `src/file${i}.ts`,
        line: i * 10,
        columnStart: 1,
        columnEnd: 10,
        mutator: "EqualityOperator",
        original: "===",
        replacement: "==",
        status: "Survived",
        testFile: `test/file${i}.test.ts`,
        srcSha256: `srchash${i}`,
        testSha256: "none",
        queuedAt: new Date().toISOString(),
      });
    }
    return items;
  }

  it("processes 3 items and a second worker skips finished keys", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "success";
    const storePath = path.join(tmpDir, "store.json");
    const runsDir = path.join(tmpDir, "runs");

    const store = new CheckpointStore(storePath);
    const runLog = new RunLog({ runsDir, nightId: "night-1" });
    const config = loadCrewConfig({
      CREW_COST_CAP_USD: "100",
      CREW_MAX_TRIES: "2",
    });

    const items = createQueueItems(3);
    let callsCount = 0;

    const worker1 = new CrewWorker({
      store,
      runLog,
      config,
      writerOptions: {
        tirionBin: fakeTirionPath,
        cwd: tmpDir,
        timeoutS: 10,
      },
    });

    await worker1.processQueue(items);

    assert.strictEqual(store.size(), 3);
    for (const item of items) {
      const rec = store.get(item.key);
      assert.ok(rec);
      assert.strictEqual(rec!.writerStatus, "proposed");
    }

    const records1 = runLog.readRecords();
    const tryFinishedCount1 = records1.filter(
      (r) => r.event === "try_finished"
    ).length;
    assert.strictEqual(tryFinishedCount1, 3);

    // Second worker on same store and log
    const store2 = new CheckpointStore(storePath);
    const runLog2 = new RunLog({ runsDir, nightId: "night-1" });

    const worker2 = new CrewWorker({
      store: store2,
      runLog: runLog2,
      config,
      writerOptions: {
        tirionBin: fakeTirionPath,
        cwd: tmpDir,
        timeoutS: 10,
      },
    });

    await worker2.processQueue(items);

    const records2 = runLog2.readRecords();
    const tryFinishedCount2 = records2.filter(
      (r) => r.event === "try_finished"
    ).length;
    // No new try_finished events added by second worker
    assert.strictEqual(tryFinishedCount2, 3);
  });

  it("kill test: SIGKILL during second item, restart skips item 1 and finishes all items", async () => {
    const storePath = path.join(tmpDir, "store.json");
    const runsDir = path.join(tmpDir, "runs");
    const logFilePath = path.join(runsDir, "night-test", "log.jsonl");

    const scriptPath = path.resolve("test/fixtures/worker-child.mjs");
    const realScript = fs.existsSync(scriptPath)
      ? scriptPath
      : path.resolve("crew/test/fixtures/worker-child.mjs");

    process.env.FAKE_TIRION_BEHAVIOR = "success";
    // Add delay so item 2 is in flight when killed
    process.env.FAKE_TIRION_DELAY_MS = "500";

    const child = fork(realScript, [tmpDir], {
      env: {
        ...process.env,
        FAKE_TIRION_BEHAVIOR: "success",
        FAKE_TIRION_DELAY_MS: "500",
      },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });

    // Wait until log file has key1 completed and key2 try_started
    let item1Finished = false;
    let item2Started = false;

    for (let attempts = 0; attempts < 40; attempts++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (fs.existsSync(logFilePath)) {
        const content = fs.readFileSync(logFilePath, "utf-8");
        const lines = content.split("\n").filter((l) => l.trim().length > 0);
        const records = lines.map((l) => JSON.parse(l));

        const key1Finished = records.some(
          (r) =>
            r.key === "key1:srchash1:testhash1" && r.event === "try_finished"
        );
        const key2Started = records.some(
          (r) =>
            r.key === "key2:srchash2:testhash2" && r.event === "try_started"
        );

        if (key1Finished) item1Finished = true;
        if (key2Started) item2Started = true;

        if (item1Finished && item2Started) {
          break;
        }
      }
    }

    assert.ok(item1Finished, "Key 1 should have finished before kill");

    // Kill child process with SIGKILL during item 2
    child.kill("SIGKILL");

    await new Promise((resolve) => {
      child.on("exit", () => resolve(null));
    });

    // Now restart worker without delay
    delete process.env.FAKE_TIRION_DELAY_MS;

    const store2 = new CheckpointStore(storePath);
    const runLog2 = new RunLog({ runsDir, nightId: "night-test" });
    const config = loadCrewConfig({ CREW_COST_CAP_USD: "100" });

    const items = [
      {
        schemaVersion: 1 as const,
        key: "key1:srchash1:testhash1",
        mutantId: "mutant1",
        strykerId: "1",
        file: "src/a.ts",
        line: 1,
        columnStart: 1,
        columnEnd: 5,
        mutator: "EqualityOperator",
        original: "==",
        replacement: "===",
        status: "Survived" as const,
        testFile: path.join(tmpDir, "test/a.test.ts"),
        srcSha256: "srchash1",
        testSha256: "none",
        queuedAt: new Date().toISOString(),
      },
      {
        schemaVersion: 1 as const,
        key: "key2:srchash2:testhash2",
        mutantId: "mutant2",
        strykerId: "2",
        file: "src/b.ts",
        line: 2,
        columnStart: 1,
        columnEnd: 5,
        mutator: "EqualityOperator",
        original: "==",
        replacement: "===",
        status: "Survived" as const,
        testFile: path.join(tmpDir, "test/b.test.ts"),
        srcSha256: "srchash2",
        testSha256: "none",
        queuedAt: new Date().toISOString(),
      },
      {
        schemaVersion: 1 as const,
        key: "key3:srchash3:testhash3",
        mutantId: "mutant3",
        strykerId: "3",
        file: "src/c.ts",
        line: 3,
        columnStart: 1,
        columnEnd: 5,
        mutator: "EqualityOperator",
        original: "==",
        replacement: "===",
        status: "Survived" as const,
        testFile: path.join(tmpDir, "test/c.test.ts"),
        srcSha256: "srchash3",
        testSha256: "none",
        queuedAt: new Date().toISOString(),
      },
    ];

    const worker2 = new CrewWorker({
      store: store2,
      runLog: runLog2,
      config,
      writerOptions: {
        tirionBin: fakeTirionPath,
        cwd: tmpDir,
        timeoutS: 10,
      },
    });

    await worker2.processQueue(items);

    const finalRecords = runLog2.readRecords();

    // Verify key 1 was NOT called again (only 1 try_finished record for key 1)
    const key1FinishedEvents = finalRecords.filter(
      (r) => r.key === "key1:srchash1:testhash1" && r.event === "try_finished"
    );
    assert.strictEqual(
      key1FinishedEvents.length,
      1,
      "Key 1 should not have been called again after resume"
    );

    // Verify all 3 keys are finished in store
    assert.strictEqual(store2.size(), 3);
    for (const item of items) {
      const rec = store2.get(item.key);
      assert.ok(rec);
      assert.strictEqual(rec!.writerStatus, "proposed");
    }
  });

  it("skips item when cost cap is reached", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "success";
    const storePath = path.join(tmpDir, "store.json");
    const runsDir = path.join(tmpDir, "runs");

    const store = new CheckpointStore(storePath);
    const runLog = new RunLog({ runsDir, nightId: "night-cap" });
    // Pre-populate runlog with a high cost to exceed cost cap
    runLog.append({
      agent: "writer",
      event: "try_finished",
      costUsd: 50.0,
      state: "writing",
    });

    const config = loadCrewConfig({
      CREW_COST_CAP_USD: "10",
    });

    const items = createQueueItems(1);
    const worker = new CrewWorker({
      store,
      runLog,
      config,
      writerOptions: {
        tirionBin: fakeTirionPath,
        cwd: tmpDir,
      },
    });

    await worker.processQueue(items);

    const rec = store.get(items[0].key);
    assert.ok(rec);
    assert.strictEqual(rec!.state, "skipped_cap");
  });

  it("retries once on exit 75 lost connection", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "exit75";
    const storePath = path.join(tmpDir, "store.json");
    const runsDir = path.join(tmpDir, "runs");

    const store = new CheckpointStore(storePath);
    const runLog = new RunLog({ runsDir, nightId: "night-retry" });
    const config = loadCrewConfig({ CREW_MAX_TRIES: "1" });

    const items = createQueueItems(1);
    const worker = new CrewWorker({
      store,
      runLog,
      config,
      writerOptions: {
        tirionBin: fakeTirionPath,
        cwd: tmpDir,
      },
    });

    await worker.processQueue(items);

    const records = runLog.readRecords();
    const tryStarted = records.filter((r) => r.event === "try_started");
    // Initial try_started + 1 rerun try_started on lost connection = 2 try_started
    assert.strictEqual(tryStarted.length, 2);
    assert.strictEqual(store.get(items[0].key)?.state, "needs_you");
  });

  it("marks key as needs_you when max tries exceeded", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "failure";
    const storePath = path.join(tmpDir, "store.json");
    const runsDir = path.join(tmpDir, "runs");

    const store = new CheckpointStore(storePath);
    const runLog = new RunLog({ runsDir, nightId: "night-fail" });
    const config = loadCrewConfig({ CREW_MAX_TRIES: "2" });

    const items = createQueueItems(1);
    const worker = new CrewWorker({
      store,
      runLog,
      config,
      writerOptions: {
        tirionBin: fakeTirionPath,
        cwd: tmpDir,
      },
    });

    await worker.processQueue(items);

    const rec = store.get(items[0].key);
    assert.ok(rec);
    assert.strictEqual(rec!.state, "needs_you");

    const records = runLog.readRecords();
    const tryFinished = records.filter((r) => r.event === "try_finished");
    assert.strictEqual(tryFinished.length, 2);
  });
});
