import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import { runScout } from "../src/scout.js";
import { verifyTest } from "../src/verifier.js";
import { loadCrewConfig } from "../src/config.js";

describe("E2E Acceptance Test", () => {
  it("runs real verifier on real colord code when CREW_E2E=1", async () => {
    if (process.env.CREW_E2E !== "1") {
      console.log("Skipping E2E test (CREW_E2E!=1)");
      return;
    }

    let cwd = process.cwd();
    if (path.basename(cwd) === "crew") {
      cwd = path.resolve(cwd, "..");
    }
    const config = loadCrewConfig(process.env);
    const testFile = "tests/crew/e2e-hex.test.ts";

    fs.mkdirSync(path.resolve(cwd, "tests/crew"), { recursive: true });

    // Step 1: Run real Scout on small colord file src/colorModels/hex.ts
    const scoutItems = await runScout({
      cwd,
      config,
      files: ["src/colorModels/hex.ts"],
    });

    assert.ok(
      scoutItems.length > 0,
      "Scout should find at least one surviving mutant in src/colorModels/hex.ts"
    );

    // Find the Regex mutant on line 5 which can be killed
    const targetItem =
      scoutItems.find((i) => i.line === 5 || i.mutator === "Regex") ||
      scoutItems[0]!;
    targetItem.testFile = testFile;

    // Step 2: Write a real jest test into tests/crew/ that kills the hex regex mutant
    const testContent = `
import { colord } from "../../src";

describe("e2e hex test", () => {
  it("rejects hex strings with leading text before hash", () => {
    expect(colord("#ff0000").toHex()).toBe("#ff0000");
    expect(colord("foo#ff0000").isValid()).toBe(false);
  });
});
`;

    fs.writeFileSync(path.resolve(cwd, testFile), testContent, "utf-8");

    try {
      // Step 3: Run real Verifier
      const verdict = await verifyTest(targetItem, 1, { cwd });

      assert.strictEqual(
        verdict.result,
        "accepted",
        `Verifier should return accepted, got ${verdict.result} (${verdict.reason})`
      );
      assert.strictEqual(
        verdict.strykerStatus,
        "Killed",
        "Stryker status must be Killed"
      );
    } finally {
      // Step 4: Cleanup every file made
      if (fs.existsSync(path.resolve(cwd, testFile))) {
        fs.unlinkSync(path.resolve(cwd, testFile));
      }
    }
  });
});
