#!/usr/bin/env node
import * as fs from "fs";
import * as path from "path";
import { runProofSet } from "./proofset.js";

async function main() {
  const cwd = process.cwd();
  const ref = process.env.PROOF_SET_REF || "HEAD";
  const outFile = process.env.PROOF_SET_OUT || "proof-set-result.json";

  try {
    const result = await runProofSet({ repoRoot: cwd, ref });
    const outPath = path.isAbsolute(outFile) ? outFile : path.join(cwd, outFile);
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2), "utf-8");

    for (const b of result.details) {
      if (b.status === "error") {
        console.log(`${b.id}: error${b.error ? ` (${b.error})` : ""}`);
      } else {
        console.log(`${b.id}: ${b.status}`);
      }
    }
    console.log(`Proof set: caught ${result.caughtCount} of ${result.totalCount}`);
    process.exit(0);
  } catch (err: any) {
    console.error(`Proof set run failed: ${err?.message || err}`);
    process.exit(1);
  }
}

main();
