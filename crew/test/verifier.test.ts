import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { verifyTest } from "../src/verifier.js";
import { QueueItem } from "../src/writer.js";

describe("Verifier Agent", () => {
  let tmpDir: string;
  let testItem: QueueItem;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "verifier-test-"));
    fs.mkdirSync(path.join(tmpDir, "tests/crew"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, "src/range.ts"),
      "export function inRange(v: number, min: number, max: number) { return v >= min && v < max; }",
      "utf-8"
    );

    testItem = {
      schemaVersion: 1,
      key: "key123:src123:test123",
      mutantId: "mutant123",
      strykerId: "412",
      file: "src/range.ts",
      line: 1,
      columnStart: 1,
      columnEnd: 10,
      mutator: "EqualityOperator",
      original: "<",
      replacement: "<=",
      status: "Survived",
      testFile: "tests/crew/range.test.ts",
      srcSha256: "src123",
      testSha256: "none",
      queuedAt: new Date().toISOString(),
    };
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("Check 1 (diff): rejects when a modified file is outside tests/crew/", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      gitRunner: async (args) => {
        if (args[0] === "status") {
          return "M src/range.ts\nM tests/crew/range.test.ts";
        }
        return "";
      },
    });

    assert.strictEqual(verdict.result, "rejected");
    assert.strictEqual(verdict.failedCheck, "diff");
    assert.ok(verdict.reason?.includes("Changed path outside tests/crew/"));
  });

  it("Check 1 (diff): rejects test containing .skip, .only or no expect statement", async () => {
    // Case A: contains .skip
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test.skip('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    const verdictSkip = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      gitRunner: async () => "M tests/crew/range.test.ts",
    });
    assert.strictEqual(verdictSkip.result, "rejected");
    assert.strictEqual(verdictSkip.failedCheck, "diff");

    // Case B: no expect statement
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { console.log('hello'); });",
      "utf-8"
    );

    const verdictNoExpect = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      gitRunner: async () => "M tests/crew/range.test.ts",
    });
    assert.strictEqual(verdictNoExpect.result, "rejected");
    assert.strictEqual(verdictNoExpect.failedCheck, "diff");
  });

  it("Check 2 (real code): accepts when all 5 jest runs pass", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    let runCount = 0;
    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 5,
      gitRunner: async () => "M tests/crew/range.test.ts",
      jestRunner: async () => {
        runCount++;
        return { code: 0, stdout: "PASS", stderr: "" };
      },
      strykerRunner: async () => ({ status: "Killed" }),
      coverageMeasurer: async () => 100,
    });

    assert.strictEqual(runCount, 5);
    assert.strictEqual(verdict.result, "accepted");
    assert.strictEqual(verdict.runs.passed, 5);
  });

  it("Check 2 (real code): rejects flaky test that passes fewer than 5 times", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    let runCount = 0;
    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 5,
      gitRunner: async () => "M tests/crew/range.test.ts",
      jestRunner: async () => {
        runCount++;
        return runCount <= 3
          ? { code: 0, stdout: "PASS", stderr: "" }
          : { code: 1, stdout: "FAIL", stderr: "random error" };
      },
    });

    assert.strictEqual(verdict.result, "rejected");
    assert.strictEqual(verdict.failedCheck, "real_code");
    assert.strictEqual(verdict.runs.passed, 3);
  });

  it("Check 2 (real code): returns possible_bug when 5 failures point to source file", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(inRange(10, 0, 10)).toBe(false); });",
      "utf-8"
    );

    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 5,
      gitRunner: async () => "M tests/crew/range.test.ts",
      jestRunner: async () => {
        return {
          code: 1,
          stdout: "FAIL tests/crew/range.test.ts",
          stderr:
            "AssertionError: Expected false, got true at inRange (src/range.ts:1:40)",
        };
      },
    });

    assert.strictEqual(verdict.result, "possible_bug");
    assert.strictEqual(verdict.failedCheck, "real_code");
    assert.strictEqual(verdict.runs.passed, 0);
  });

  it("Check 3 (mutant): rejects when target mutant survives", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 5,
      gitRunner: async () => "M tests/crew/range.test.ts",
      jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
      strykerRunner: async () => ({ status: "Survived" }),
    });

    assert.strictEqual(verdict.result, "rejected");
    assert.strictEqual(verdict.failedCheck, "mutant");
    assert.strictEqual(verdict.strykerStatus, "Survived");
  });

  it("Check 4 (coverage): rejects when line coverage drops", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    let callCount = 0;
    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 5,
      gitRunner: async () => "M tests/crew/range.test.ts",
      jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
      strykerRunner: async () => ({ status: "Killed" }),
      coverageMeasurer: async () => {
        callCount++;
        return callCount === 1 ? 90 : 80;
      },
    });

    assert.strictEqual(verdict.result, "rejected");
    assert.strictEqual(verdict.failedCheck, "coverage");
  });

  it("Rollback: triggers rollback on rejection", async () => {
    let rollbackExecuted = false;

    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      gitRunner: async (args) => {
        if (args[0] === "checkout" || args[0] === "clean") {
          rollbackExecuted = true;
          return "";
        }
        return "M tests/crew/range.test.ts";
      },
      jestRunner: async () => ({ code: 1, stdout: "FAIL", stderr: "error" }),
    });

    assert.strictEqual(verdict.result, "rejected");
    assert.ok(rollbackExecuted, "Rollback should have executed on rejection");
  });

  it("handles non-existent test file and snapshot-only assertion", async () => {
    // Non-existent test file
    const missingItem = { ...testItem, testFile: "tests/crew/missing.test.ts" };
    const verdictMissing = await verifyTest(missingItem, 1, {
      cwd: tmpDir,
      gitRunner: async () => "M tests/crew/missing.test.ts",
    });
    assert.strictEqual(verdictMissing.result, "rejected");
    assert.strictEqual(verdictMissing.failedCheck, "diff");

    // Snapshot only assertion
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(1).toMatchSnapshot(); });",
      "utf-8"
    );
    const verdictSnapshot = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      gitRunner: async () => "M tests/crew/range.test.ts",
    });
    assert.strictEqual(verdictSnapshot.result, "rejected");
    assert.strictEqual(verdictSnapshot.failedCheck, "diff");
  });

  it("handles fallback gitRunner and execFileSync errors gracefully", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "tests/crew/range.test.ts"),
      "test('inRange', () => { expect(true).toBe(true); });",
      "utf-8"
    );

    // Call verifyTest without gitRunner, jestRunner, strykerRunner, coverageMeasurer
    const verdict = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 1,
      jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
      strykerRunner: async () => ({ status: "Killed" }),
      coverageMeasurer: async () => 100,
    });
    assert.strictEqual(verdict.result, "accepted");

    // Stryker status non-Killed branch
    const verdictStryker = await verifyTest(testItem, 1, {
      cwd: tmpDir,
      reruns: 1,
      gitRunner: async () => "M tests/crew/range.test.ts",
      jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
      strykerRunner: async () => ({ status: "Timeout" }),
    });
    assert.strictEqual(verdictStryker.result, "rejected");
    assert.strictEqual(verdictStryker.failedCheck, "mutant");
  });
});
