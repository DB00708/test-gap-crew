#!/usr/bin/env node
import * as fs from "fs";
import * as path from "path";
import { runProofSet } from "./proofset.js";

export interface ProofSetCliOptions {
  cwd: string;
  ref: string;
  /** File name for the result; it is always written inside cwd. */
  outName: string;
  run?: typeof runProofSet;
  log?: (line: string) => void;
}

/** Runs the proof set and returns the exit code: 0 when it ran (even with misses), 1 when it failed. */
export async function runProofSetCli(options: ProofSetCliOptions): Promise<number> {
  const run = options.run || runProofSet;
  const log = options.log || ((line: string) => console.log(line));
  try {
    const result = await run({ repoRoot: options.cwd, ref: options.ref });
    // Only a plain file name is used, so the result cannot be written outside cwd.
    const outPath = path.join(options.cwd, path.basename(options.outName));
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2), "utf-8");

    for (const b of result.details) {
      const reason = b.status === "error" && b.error ? ` (${b.error})` : "";
      log(`${b.id}: ${b.status}${reason}`);
    }
    log(`Proof set: caught ${result.caughtCount} of ${result.totalCount}`);
    return 0;
  } catch (err: unknown) {
    log(`Proof set run failed: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

const invokedDirectly = (process.argv[1] || "").endsWith("proofset-cli.js");
if (invokedDirectly) {
  runProofSetCli({
    cwd: process.cwd(),
    ref: process.env.PROOF_SET_REF || "HEAD",
    outName: process.env.PROOF_SET_OUT || "proof-set-result.json",
  })
    .then((code) => process.exit(code))
    .catch(() => process.exit(1));
}
