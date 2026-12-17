import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import { verifyTest } from "../src/verifier.js";
import { QueueItem } from "../src/writer.js";

describe("E2E Acceptance Test", () => {
  it("runs real verifier on real colord code when CREW_E2E=1", async () => {
    if (process.env.CREW_E2E !== "1") {
      console.log("Skipping E2E test (CREW_E2E!=1)");
      return;
    }

    const cwd = process.cwd();
    const testFile = "tests/crew/hex.test.ts";

    fs.mkdirSync(path.resolve(cwd, "tests/crew"), { recursive: true });

    // Write a real jest test that imports colord and tests hex format
    const testContent = `
import { colord } from "../../src/index";

describe("hex test", () => {
  it("parses and formats hex colors correctly", () => {
    expect(colord("#ff0000").toHex()).toBe("#ff0000");
    expect(colord("#00ff00").toHex()).toBe("#00ff00");
  });
});
`;

    fs.writeFileSync(path.resolve(cwd, testFile), testContent, "utf-8");

    const item: QueueItem = {
      schemaVersion: 1,
      key: "e2e_key:src_hex:test_hex",
      mutantId: "e2e_mutant",
      strykerId: "1",
      file: "src/colorModels/hex.ts",
      line: 10,
      columnStart: 1,
      columnEnd: 10,
      mutator: "EqualityOperator",
      original: "==",
      replacement: "===",
      status: "Survived",
      testFile,
      srcSha256: "src_hex",
      testSha256: "none",
      queuedAt: new Date().toISOString(),
    };

    try {
      const verdict = await verifyTest(item, 1, { cwd });
      assert.strictEqual(verdict.result, "accepted");
    } finally {
      if (fs.existsSync(path.resolve(cwd, testFile))) {
        fs.unlinkSync(path.resolve(cwd, testFile));
      }
    }
  });
});
