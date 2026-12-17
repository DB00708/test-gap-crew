import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { QueueItem, buildWriterPrompt, runWriter } from "../src/writer.js";

describe("Writer with fake-tirion", () => {
  let tmpDir: string;
  let fakeTirionPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "writer-test-"));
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

  function makeItem(testFileName = "test/sample.test.ts"): QueueItem {
    return {
      schemaVersion: 1,
      key: "mutant1:srchash:testhash",
      mutantId: "mutant1",
      strykerId: "1",
      file: "src/sample.ts",
      line: 10,
      columnStart: 1,
      columnEnd: 10,
      mutator: "EqualityOperator",
      original: "===",
      replacement: "==",
      status: "Survived",
      testFile: testFileName,
      srcSha256: "srchash",
      testSha256: "none",
      queuedAt: new Date().toISOString(),
    };
  }

  it("parses success when test file is modified", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "success";
    const item = makeItem("test/sample.test.ts");

    const result = await runWriter(item, 1, undefined, {
      tirionBin: fakeTirionPath,
      cwd: tmpDir,
      timeoutS: 10,
    });

    assert.strictEqual(result.status, "proposed");
    assert.strictEqual(result.exitCode, 0);
    assert.strictEqual(result.sessionId, "sess-fake-succ-123");
    assert.strictEqual(result.costUsd, 0.05);
    assert.ok(result.diff && result.diff.length > 0);
  });

  it("parses no_change when test file is not modified", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "no_change";
    const item = makeItem("test/sample.test.ts");

    const result = await runWriter(item, 1, undefined, {
      tirionBin: fakeTirionPath,
      cwd: tmpDir,
      timeoutS: 10,
    });

    assert.strictEqual(result.status, "no_change");
    assert.strictEqual(result.exitCode, 0);
    assert.strictEqual(result.sessionId, "sess-fake-nochange-123");
    assert.strictEqual(result.costUsd, 0.02);
  });

  it("parses failure when exit code is 1", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "failure";
    const item = makeItem();

    const result = await runWriter(item, 1, undefined, {
      tirionBin: fakeTirionPath,
      cwd: tmpDir,
      timeoutS: 10,
    });

    assert.strictEqual(result.status, "failed_try");
    assert.strictEqual(result.exitCode, 1);
    assert.strictEqual(result.costUsd, 0.01);
  });

  it("parses exit 75 as lost_connection", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "exit75";
    const item = makeItem();

    const result = await runWriter(item, 1, undefined, {
      tirionBin: fakeTirionPath,
      cwd: tmpDir,
      timeoutS: 10,
    });

    assert.strictEqual(result.status, "lost_connection");
    assert.strictEqual(result.exitCode, 75);
  });

  it("parses config error when exit code is 2", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "config_error";
    const item = makeItem();

    const result = await runWriter(item, 1, undefined, {
      tirionBin: fakeTirionPath,
      cwd: tmpDir,
      timeoutS: 10,
    });

    assert.strictEqual(result.status, "config_error");
    assert.strictEqual(result.exitCode, 2);
  });

  it("parses timeout when process hangs past timeout", async () => {
    process.env.FAKE_TIRION_BEHAVIOR = "timeout";
    const item = makeItem();

    const result = await runWriter(item, 1, undefined, {
      tirionBin: fakeTirionPath,
      cwd: tmpDir,
      timeoutS: 1, // 1 second timeout for fast test
    });

    assert.strictEqual(result.status, "timed_out");
  });

  it("builds writer prompt for try 1 and try 2 with rejection reason", () => {
    const item = makeItem();
    const prompt1 = buildWriterPrompt(item, 1);
    assert.ok(prompt1.includes("Rules:"));
    assert.ok(prompt1.includes("Source File Path: src/sample.ts"));
    assert.ok(!prompt1.includes("Previous Attempt Rejection Reason"));

    const prompt2 = buildWriterPrompt(item, 2, "Test failed on real code");
    assert.ok(prompt2.includes("Previous Attempt Rejection Reason:"));
    assert.ok(prompt2.includes("Test failed on real code"));
  });

  it("passes extra Tirion flags from CREW_TIRION_ARGS split on spaces", async () => {
    let capturedArgs: string[] = [];
    const item = makeItem();
    const customRunner = {
      run: async (opts: any) => {
        capturedArgs = opts.profile?.args || [];
        return {
          exitCode: 0,
          stdout: JSON.stringify({
            outcome: { status: "completed" },
            exit_code: 0,
            session_id: "sess-args-test",
          }),
          stderr: "",
          timedOut: false,
          status: "completed",
        };
      },
    };

    await runWriter(item, 1, undefined, {
      runner: customRunner as any,
      cwd: tmpDir,
      env: {
        ...process.env,
        CREW_TIRION_ARGS: "--build-provider-profile google --build-base-model gemini-3.5-flash",
      },
    });

    assert.ok(capturedArgs.includes("--build-provider-profile"));
    assert.ok(capturedArgs.includes("google"));
    assert.ok(capturedArgs.includes("--build-base-model"));
    assert.ok(capturedArgs.includes("gemini-3.5-flash"));
    const profileIdx = capturedArgs.indexOf("--build-provider-profile");
    const timeoutIdx = capturedArgs.indexOf("--timeout");
    assert.ok(profileIdx > timeoutIdx, "CREW_TIRION_ARGS must come after fixed flags");
  });
});
