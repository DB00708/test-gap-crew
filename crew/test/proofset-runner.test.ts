import { test, describe, beforeEach, afterEach } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFileSync } from "child_process";
import { runProofSet, defaultJestRunner, JestRunner } from "../src/proofset.js";
import { buildReportData } from "../src/reporter.js";
import { runProofSetCli } from "../src/proofset-cli.js";

function git(cwd: string, args: string[]): void {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

function makeRepo(bugs: unknown[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proofset-runner-"));
  git(dir, ["init"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test User"]);
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "src", "a.ts"), "export const a = 1;\n");
  fs.mkdirSync(path.join(dir, "proof-set"));
  fs.writeFileSync(path.join(dir, "proof-set", "bugs.json"), JSON.stringify({ bugs }));
  git(dir, ["add", "."]);
  git(dir, ["commit", "-m", "init"]);
  return dir;
}

const bug = {
  id: "b1",
  changelog: "Fix a",
  file: "src/a.ts",
  find: "export const a = 1;",
  replace: "export const a = 2;",
};

describe("runProofSet error paths", () => {
  let dir: string;
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("throws when the bugs file is missing", async () => {
    dir = makeRepo([bug]);
    await assert.rejects(
      runProofSet({ repoRoot: dir, bugsFile: path.join(dir, "nope.json"), runJest: async () => ({ numFailedTests: 0, numTotalTests: 1 }) }),
      /Bugs file not found/
    );
  });

  test("a bug whose file is missing is an error", async () => {
    dir = makeRepo([{ ...bug, file: "src/missing.ts" }]);
    const res = await runProofSet({ repoRoot: dir, runJest: async () => ({ numFailedTests: 0, numTotalTests: 1 }) });
    assert.strictEqual(res.details[0].status, "error");
    assert.match(res.details[0].error || "", /does not exist/);
    assert.strictEqual(res.caughtCount, 0);
  });

  test("a crew run that throws is an error, not caught", async () => {
    dir = makeRepo([bug]);
    let call = 0;
    const runJest: JestRunner = async () => {
      call++;
      if (call === 1) return { numFailedTests: 0, numTotalTests: 1 };
      throw new Error("Jest execution timed out");
    };
    const res = await runProofSet({ repoRoot: dir, runJest });
    assert.strictEqual(res.details[0].status, "error");
    assert.match(res.details[0].error || "", /Crew tests run failed/);
  });

  test("an original-tests run that throws is an error", async () => {
    dir = makeRepo([bug]);
    let call = 0;
    const runJest: JestRunner = async () => {
      call++;
      if (call <= 2) return { numFailedTests: call === 2 ? 1 : 0, numTotalTests: 1 };
      throw new Error("boom");
    };
    const res = await runProofSet({ repoRoot: dir, runJest });
    assert.strictEqual(res.details[0].status, "error");
    assert.match(res.details[0].error || "", /Original tests run failed/);
  });

  test("a baseline run that throws marks every bug an error", async () => {
    dir = makeRepo([bug]);
    const res = await runProofSet({ repoRoot: dir, runJest: async () => { throw new Error("no jest"); } });
    assert.strictEqual(res.baselineCrewPassed, false);
    assert.strictEqual(res.details[0].status, "error");
    assert.match(res.details[0].error || "", /no jest/);
  });

  test("a replace text with $ is written literally", async () => {
    dir = makeRepo([{ ...bug, replace: "export const a = '$&';" }]);
    let seen = "";
    let call = 0;
    const runJest: JestRunner = async (cwd) => {
      call++;
      if (call === 2) seen = fs.readFileSync(path.join(cwd, "src", "a.ts"), "utf-8");
      return { numFailedTests: 0, numTotalTests: 1 };
    };
    await runProofSet({ repoRoot: dir, runJest });
    assert.ok(seen.includes("'$&'"));
  });
});

describe("defaultJestRunner with a fake npx", () => {
  let binDir: string;
  let workDir: string;
  const savedPath = process.env.PATH;

  function fakeNpx(body: string): void {
    const script = path.join(binDir, "npx");
    fs.writeFileSync(script, `#!/usr/bin/env node\n${body}\n`);
    fs.chmodSync(script, 0o755);
  }

  beforeEach(() => {
    binDir = fs.mkdtempSync(path.join(os.tmpdir(), "fake-npx-"));
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), "fake-npx-work-"));
    process.env.PATH = `${binDir}${path.delimiter}${savedPath}`;
  });

  afterEach(() => {
    process.env.PATH = savedPath;
    fs.rmSync(binDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  const writeJson = (json: string) =>
    `const out = process.argv.find(a => a.startsWith("--outputFile=")).slice(13);\nrequire("fs").writeFileSync(out, ${JSON.stringify(json)});\nprocess.exit(1);`;

  test("reads failed and total tests from the JSON", async () => {
    fakeNpx(writeJson(JSON.stringify({ numFailedTests: 2, numTotalTests: 9, success: false })));
    const res = await defaultJestRunner(workDir, ["tests/crew"]);
    assert.deepStrictEqual(res, { numFailedTests: 2, numTotalTests: 9 });
  });

  test("counts a suite that fails to load as a failure", async () => {
    fakeNpx(writeJson(JSON.stringify({ numFailedTests: 0, numRuntimeErrorTestSuites: 1, numTotalTests: 0, success: false })));
    const res = await defaultJestRunner(workDir, ["tests/crew"]);
    assert.strictEqual(res.numFailedTests, 1);
  });

  test("counts an unsuccessful run with no failed test as a failure", async () => {
    fakeNpx(writeJson(JSON.stringify({ numFailedTests: 0, numTotalTests: 3, success: false })));
    const res = await defaultJestRunner(workDir, ["tests/crew"]);
    assert.strictEqual(res.numFailedTests, 1);
  });

  test("a clean run reports no failures", async () => {
    fakeNpx(writeJson(JSON.stringify({ numFailedTests: 0, numTotalTests: 3, success: true })));
    const res = await defaultJestRunner(workDir, ["tests/crew"]);
    assert.strictEqual(res.numFailedTests, 0);
  });

  test("a missing output file is an error", async () => {
    fakeNpx("process.exit(1);");
    await assert.rejects(defaultJestRunner(workDir, ["tests/crew"]), /output file missing/);
  });
});

describe("reporter reads the proof set file the night writes", () => {
  let dir: string;
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("uses runs/<night>/proof-set-result.json when present", () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "proofset-report-"));
    const nightDir = path.join(dir, "runs", "n1");
    fs.mkdirSync(nightDir, { recursive: true });
    fs.writeFileSync(
      path.join(nightDir, "proof-set-result.json"),
      JSON.stringify({ enabled: true, caughtCount: 2, totalCount: 5, caughtByOriginalCount: 5, baselineCrewPassed: true, details: [] })
    );
    const data = buildReportData({ nightId: "n1", cwd: dir });
    assert.strictEqual(data.proofSet.enabled, true);
    assert.strictEqual(data.proofSet.caughtCount, 2);
    assert.strictEqual(data.proofSet.totalCount, 5);
  });

  test("a broken proof set file leaves the section disabled", () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "proofset-report-"));
    const nightDir = path.join(dir, "runs", "n1");
    fs.mkdirSync(nightDir, { recursive: true });
    fs.writeFileSync(path.join(nightDir, "proof-set-result.json"), "{not json");
    const data = buildReportData({ nightId: "n1", cwd: dir });
    assert.strictEqual(data.proofSet.enabled, false);
  });
});

describe("proof set CLI", () => {
  let dir: string;
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("writes the result inside cwd and prints a summary", async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "proofset-cli-"));
    const lines: string[] = [];
    const code = await runProofSetCli({
      cwd: dir,
      ref: "HEAD",
      outName: "../escape/result.json",
      log: (l) => lines.push(l),
      run: async () => ({
        enabled: true,
        ref: "HEAD",
        generatedAt: "t",
        baselineCrewPassed: true,
        caughtCount: 1,
        totalCount: 2,
        caughtByOriginalCount: 2,
        details: [
          { id: "a", changelog: "", file: "f", caughtByCrew: true, caughtByOriginal: true, status: "caught", failingCrewTests: 1 },
          { id: "b", changelog: "", file: "f", caughtByCrew: false, caughtByOriginal: true, status: "error", failingCrewTests: 0, error: "x" },
        ],
      }),
    });
    assert.strictEqual(code, 0);
    assert.ok(fs.existsSync(path.join(dir, "result.json")));
    assert.deepStrictEqual(lines, ["a: caught", "b: error (x)", "Proof set: caught 1 of 2"]);
  });

  test("returns 1 when the run fails", async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "proofset-cli-"));
    const lines: string[] = [];
    const code = await runProofSetCli({
      cwd: dir,
      ref: "HEAD",
      outName: "r.json",
      log: (l) => lines.push(l),
      run: async () => {
        throw new Error("nope");
      },
    });
    assert.strictEqual(code, 1);
    assert.match(lines[0], /nope/);
  });
});
