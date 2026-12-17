import * as path from "path";
import { loadCrewConfig } from "./config.js";
import { RunLog } from "./runlog.js";
import { CheckpointStore } from "./store.js";
import { QueueItem } from "./writer.js";
import { CrewWorker } from "./worker.js";

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const storePath = path.join(rootDir, "runs", "spike-store.json");
  const store = new CheckpointStore(storePath);
  const runLog = new RunLog({
    runsDir: path.join(rootDir, "runs"),
    nightId: "spike",
  });
  const config = loadCrewConfig();

  const fixtureItem: QueueItem = {
    schemaVersion: 1,
    key: "spike-key:srchash:testhash",
    mutantId: "spike-mutant-1",
    strykerId: "1",
    file: "src/colors/hex.ts",
    line: 10,
    columnStart: 5,
    columnEnd: 15,
    mutator: "EqualityOperator",
    original: "===",
    replacement: "==",
    status: "Survived",
    testFile: "test/colors/hex.test.ts",
    srcSha256: "srchash",
    testSha256: "none",
    queuedAt: new Date().toISOString(),
  };

  const tirionBin = process.env.CREW_TIRION_BIN || "tirion";

  console.log(`Running spike against binary: ${tirionBin}`);
  const worker = new CrewWorker({
    store,
    runLog,
    config,
    writerOptions: {
      tirionBin,
      cwd: rootDir,
      timeoutS: config.tirionTimeoutS,
    },
  });

  await worker.processQueue([fixtureItem]);
  console.log("Spike finished successfully. Store state:", store.get(fixtureItem.key));
}

main().catch((err) => {
  console.error("Spike failed:", err);
  process.exit(1);
});
