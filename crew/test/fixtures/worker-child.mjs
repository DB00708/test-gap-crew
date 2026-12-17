import * as fs from "node:fs";
import * as path from "node:path";
import { CheckpointStore } from "../../dist/src/store.js";
import { RunLog } from "../../dist/src/runlog.js";
import { CrewWorker } from "../../dist/src/worker.js";
import { loadCrewConfig } from "../../dist/src/config.js";

const workDir = process.argv[2];
if (!workDir) {
  console.error("Missing workDir argument");
  process.exit(1);
}

const storePath = path.join(workDir, "store.json");
const store = new CheckpointStore(storePath);
const runLog = new RunLog({ runsDir: path.join(workDir, "runs"), nightId: "night-test" });
const config = loadCrewConfig();

const fakeTirionPath = path.resolve("test/fixtures/fake-tirion.mjs");

const items = [
  {
    schemaVersion: 1,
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
    status: "Survived",
    testFile: path.join(workDir, "test/a.test.ts"),
    srcSha256: "srchash1",
    testSha256: "none",
    queuedAt: new Date().toISOString(),
  },
  {
    schemaVersion: 1,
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
    status: "Survived",
    testFile: path.join(workDir, "test/b.test.ts"),
    srcSha256: "srchash2",
    testSha256: "none",
    queuedAt: new Date().toISOString(),
  },
  {
    schemaVersion: 1,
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
    status: "Survived",
    testFile: path.join(workDir, "test/c.test.ts"),
    srcSha256: "srchash3",
    testSha256: "none",
    queuedAt: new Date().toISOString(),
  },
];

const worker = new CrewWorker({
  store,
  runLog,
  config,
  writerOptions: {
    tirionBin: fakeTirionPath,
    cwd: workDir,
    timeoutS: 10,
  },
});

console.log("WORKER_STARTED");
await worker.processQueue(items);
console.log("WORKER_COMPLETED");
