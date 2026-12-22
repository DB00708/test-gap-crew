import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { CheckpointStore } from "../src/store.js";
import { RunLog } from "../src/runlog.js";
import { loadCrewConfig } from "../src/config.js";
import {
  runGatekeeper,
  GitHubClient,
  GitHubPullRequest,
  CheckStatusResult,
  DefaultGitHubClient,
  computeBranchName,
} from "../src/gatekeeper.js";

class FakeGitHubClient implements GitHubClient {
  public openPrs: Map<string, GitHubPullRequest> = new Map();
  public checkStatuses: Map<string, CheckStatusResult> = new Map();
  public prsCreated: Array<{ branch: string; title: string; body: string }> = [];
  public mergedPrNumbers: number[] = [];
  public nextPrNumber = 100;

  async findOpenPullRequest(branch: string): Promise<GitHubPullRequest | null> {
    return this.openPrs.get(branch) || null;
  }

  async createPullRequest(
    branch: string,
    title: string,
    body: string
  ): Promise<GitHubPullRequest> {
    this.prsCreated.push({ branch, title, body });
    const prNumber = this.nextPrNumber++;
    const pr: GitHubPullRequest = {
      number: prNumber,
      headSha: `sha-${prNumber}`,
      state: "open",
    };
    this.openPrs.set(branch, pr);
    return pr;
  }

  async getCheckStatus(ref: string, requiredChecks?: string[]): Promise<CheckStatusResult> {
    return (
      this.checkStatuses.get(ref) || {
        completed: true,
        success: true,
        ci: "pass",
        sonarGate: "OK",
      }
    );
  }

  async mergePullRequest(prNumber: number): Promise<boolean> {
    this.mergedPrNumbers.push(prNumber);
    return true;
  }
}

describe("Gatekeeper Agent", () => {
  const nightId = "test-night-gatekeeper";

  it("finds an existing PR and reuses it", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-1-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.openPrs.set(computeBranchName(nightId, "src-range-ts", ["key1"]), {
        number: 42,
        headSha: "sha-42",
        state: "open",
      });

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]!.prNumber, 42);
      assert.strictEqual(fakeGithub.prsCreated.length, 0); // Reused existing PR!
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("merges only on green checks", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-2-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.checkStatuses.set("sha-100", {
        completed: true,
        success: true,
        ci: "pass",
        sonarGate: "OK",
      });

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]!.result, "merged");
      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 1);
      assert.strictEqual(store.get("key1")?.state, "merged");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("never merges on red checks", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-3-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.checkStatuses.set("sha-100", {
        completed: true,
        success: false,
        ci: "fail",
        sonarGate: "ERROR",
      });

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]!.result, "blocked");
      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 0); // Never merged
      assert.strictEqual(store.get("key1")?.state, "pr_blocked");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("marks waiting after the wait limit and logs timeout record", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-4-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.checkStatuses.set("sha-100", {
        completed: false,
        success: false,
        ci: "pending",
        sonarGate: "pending",
      });

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
        maxWaitMs: 10,
        pollIntervalMs: 0,
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]!.result, "waiting");
      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 0);
      assert.strictEqual(store.get("key1")?.state, "in_pr");

      const logRecords = runLog.readRecords();
      const timeoutLog = logRecords.find(
        (r) => r.agent === "gatekeeper" && r.event === "blocked" && r.detail?.reason === "wait_timeout"
      );
      assert.ok(timeoutLog, "Must log a gatekeeper timeout record");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("sends possible_bug to its own branch", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-5-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "possible_bug",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]!.branch, computeBranchName(nightId, "possible-bugs", ["key1"]));
      assert.strictEqual(records[0]!.result, "blocked"); // Never merged
      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 0);
      assert.strictEqual(store.get("key1")?.state, "possible_bug");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("restart after a merge does not merge or open a PR again", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-6-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        state: "merged",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
      });

      assert.strictEqual(records.length, 0);
      assert.strictEqual(fakeGithub.prsCreated.length, 0);
      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("push call gets extra-header environment with base64 token and arguments hold no token", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-7-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const secretToken = "secret_gh_token_12345";
      const config = loadCrewConfig({ GITHUB_TOKEN: secretToken, GITHUB_REPOSITORY: "owner/repo" });

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const gitCalls: Array<{ args: string[]; env?: Record<string, string> }> = [];
      const gitRunner = async (args: string[], env?: Record<string, string>) => {
        gitCalls.push({ args, env });
        return "";
      };

      const fakeGithub = new FakeGitHubClient();

      await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner,
      });

      const pushCall = gitCalls.find((c) => c.args[0] === "push");
      assert.ok(pushCall, "git push must be called");
      assert.ok(!pushCall.args.some((a) => a.includes(secretToken)), "push arguments must not contain token");

      assert.ok(pushCall.env, "push call must have extra environment");
      assert.strictEqual(pushCall.env.GIT_CONFIG_COUNT, "1");
      assert.strictEqual(pushCall.env.GIT_CONFIG_KEY_0, "http.https://github.com/.extraheader");
      const expectedB64 = Buffer.from(`x-access-token:${secretToken}`).toString("base64");
      assert.strictEqual(pushCall.env.GIT_CONFIG_VALUE_0, `AUTHORIZATION: basic ${expectedB64}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("a failing push gives pr_blocked with no token in the log", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-8-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const secretToken = "secret_push_failure_token";
      const config = loadCrewConfig({ GITHUB_TOKEN: secretToken, GITHUB_REPOSITORY: "owner/repo" });

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const gitRunner = async (args: string[]) => {
        if (args[0] === "push") {
          throw new Error(`fatal: could not read Username for token ${secretToken}`);
        }
        return "";
      };

      const fakeGithub = new FakeGitHubClient();

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner,
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]?.result, "blocked");
      assert.strictEqual(store.get("key1")?.state, "pr_blocked");

      const logPath = path.join(tmpDir, "log.jsonl");
      if (fs.existsSync(logPath)) {
        const content = fs.readFileSync(logPath, "utf-8");
        assert.ok(!content.includes(secretToken), "log must not contain secret token");
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("does not merge if head SHA changed before merge", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-sha-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "test/range.test.ts",
        acceptedTest: { path: "test/range.test.ts", content: "test('x', () => expect(1).toBe(1));" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();
      const branch = computeBranchName(nightId, "src-range-ts", ["key1"]);
      const pr: GitHubPullRequest = { number: 88, headSha: "old-sha", state: "open" };
      fakeGithub.openPrs.set(branch, pr);

      fakeGithub.checkStatuses.set("old-sha", {
        completed: true,
        success: true,
        ci: "pass",
        sonarGate: "OK",
      });
      fakeGithub.checkStatuses.set("new-sha", {
        completed: false,
        success: false,
        ci: "pending",
        sonarGate: "pending",
      });

      // Simulate head SHA changing right when findOpenPullRequest is re-queried before merge
      let findCount = 0;
      const originalFind = fakeGithub.findOpenPullRequest.bind(fakeGithub);
      fakeGithub.findOpenPullRequest = async (b: string) => {
        findCount++;
        if (findCount > 1) {
          // On second lookup (just before merge call), return PR with updated head SHA
          return { number: 88, headSha: "new-sha", state: "open" };
        }
        return originalFind(b);
      };

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner: async () => "",
        maxWaitMs: 10,
        pollIntervalMs: 0,
      });

      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 0, "Must not merge with old SHA");
      assert.strictEqual(records[0]!.result, "waiting");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("two mutants in the same source file are both accepted; Gatekeeper branch gets both test files even after rollbackChanges", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-two-mutants-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        testFile: "tests/crew/range.m1.test.ts",
        acceptedTest: { path: "tests/crew/range.m1.test.ts", content: "// test 1 content" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      store.set("key2", {
        key: "key2",
        mutantId: "m2",
        file: "src/range.ts",
        testFile: "tests/crew/range.m2.test.ts",
        acceptedTest: { path: "tests/crew/range.m2.test.ts", content: "// test 2 content" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      fs.rmSync(path.join(tmpDir, "tests/crew"), { recursive: true, force: true });

      const addedFiles: string[] = [];
      const gitRunner = async (args: string[]) => {
        if (args[0] === "add") {
          addedFiles.push(args[1]);
        }
        return "";
      };

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.checkStatuses.set("sha-100", {
        completed: true,
        success: true,
        ci: "pass",
        sonarGate: "OK",
      });

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner,
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]?.result, "merged");
      assert.ok(addedFiles.includes("tests/crew/range.m1.test.ts"));
      assert.ok(addedFiles.includes("tests/crew/range.m2.test.ts"));
      assert.strictEqual(fs.readFileSync(path.join(tmpDir, "tests/crew/range.m1.test.ts"), "utf-8"), "// test 1 content");
      assert.strictEqual(fs.readFileSync(path.join(tmpDir, "tests/crew/range.m2.test.ts"), "utf-8"), "// test 2 content");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("a restart after Verifier accepted a key, with test file deleted from disk, still commits that test from store", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-restart-store-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig();

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/utils.ts",
        testFile: "tests/crew/utils.m1.test.ts",
        acceptedTest: { path: "tests/crew/utils.m1.test.ts", content: "// accepted test from store" },
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      assert.strictEqual(fs.existsSync(path.join(tmpDir, "tests/crew/utils.m1.test.ts")), false);

      const addedFiles: string[] = [];
      const gitRunner = async (args: string[]) => {
        if (args[0] === "add") {
          addedFiles.push(args[1]);
        }
        return "";
      };

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.checkStatuses.set("sha-100", {
        completed: true,
        success: true,
        ci: "pass",
        sonarGate: "OK",
      });

      const records = await runGatekeeper({
        cwd: tmpDir,
        nightId,
        store,
        runLog,
        config,
        githubClient: fakeGithub,
        gitRunner,
      });

      assert.strictEqual(records.length, 1);
      assert.strictEqual(records[0]?.result, "merged");
      assert.ok(addedFiles.includes("tests/crew/utils.m1.test.ts"));
      assert.strictEqual(fs.readFileSync(path.join(tmpDir, "tests/crew/utils.m1.test.ts"), "utf-8"), "// accepted test from store");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("produces unique branch names based on key hash, reuses name for same keys, and keeps prefix", () => {
    const night = "night-hash-test";
    const slug = "src-colorModels-hslString-ts";
    const keysA = ["key1", "key2"];
    const keysB = ["key1", "key3"];
    const keysAReordered = ["key2", "key1"];

    const branchA = computeBranchName(night, slug, keysA);
    const branchB = computeBranchName(night, slug, keysB);
    const branchAReordered = computeBranchName(night, slug, keysAReordered);

    assert.notStrictEqual(branchA, branchB, "different keys produce different branch names");
    assert.strictEqual(branchA, branchAReordered, "same keys produce the same branch name");
    assert.ok(branchA.startsWith(`night/${night}/${slug}-`), "keeps night/<nightId>/<fileSlug>- prefix");
  });
});

describe("DefaultGitHubClient", () => {
  const origFetch = globalThis.fetch;

  it("handles findOpenPullRequest with or without repository and fetch outcomes", async () => {
    const noRepoClient = new DefaultGitHubClient();
    assert.strictEqual(await noRepoClient.findOpenPullRequest("branch1"), null);

    const badRepoClient = new DefaultGitHubClient("token", "invalidrepo");
    assert.strictEqual(await badRepoClient.findOpenPullRequest("branch1"), null);

    const client = new DefaultGitHubClient("token", "owner/repo");

    // Success response with PR
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => [{ number: 10, head: { sha: "sha10" }, state: "open", html_url: "url10" }],
    })) as any;
    const pr = await client.findOpenPullRequest("branch1");
    assert.deepStrictEqual(pr, { number: 10, headSha: "sha10", state: "open", htmlUrl: "url10" });

    // Success response with empty array
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => [],
    })) as any;
    assert.strictEqual(await client.findOpenPullRequest("branch1"), null);

    // Non-ok response
    globalThis.fetch = (async () => ({
      ok: false,
    })) as any;
    assert.strictEqual(await client.findOpenPullRequest("branch1"), null);

    // Exception during fetch
    globalThis.fetch = (async () => {
      throw new Error("Network error");
    }) as any;
    assert.strictEqual(await client.findOpenPullRequest("branch1"), null);

    globalThis.fetch = origFetch;
  });

  it("handles createPullRequest with or without repository and fetch outcomes", async () => {
    const noRepoClient = new DefaultGitHubClient();
    const dummyPr = await noRepoClient.createPullRequest("b1", "t1", "body1");
    assert.strictEqual(typeof dummyPr.number, "number");
    assert.strictEqual(dummyPr.state, "open");

    const client = new DefaultGitHubClient("token", "owner/repo");

    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({ number: 20, head: { sha: "sha20" }, state: "open", html_url: "url20" }),
    })) as any;
    const pr = await client.createPullRequest("b1", "t1", "body1");
    assert.strictEqual(pr.number, 20);

    globalThis.fetch = (async () => ({
      ok: false,
      status: 400,
      text: async () => "Bad request",
    })) as any;
    await assert.rejects(
      async () => client.createPullRequest("b1", "t1", "body1"),
      /Failed to create PR/
    );

    globalThis.fetch = origFetch;
  });

  it("handles getCheckStatus with or without repository and check runs", async () => {
    const noRepoClient = new DefaultGitHubClient();
    const statusNoRepo = await noRepoClient.getCheckStatus("sha1");
    assert.strictEqual(statusNoRepo.success, false, "Missing repo must fail closed");
    assert.strictEqual(statusNoRepo.completed, false);
    assert.strictEqual(statusNoRepo.ci, "pending");
    assert.strictEqual(statusNoRepo.sonarGate, "pending");

    const client = new DefaultGitHubClient("token", "owner/repo");

    // Non-ok fetch
    globalThis.fetch = (async () => ({ ok: false })) as any;
    const statusFailFetch = await client.getCheckStatus("sha1");
    assert.strictEqual(statusFailFetch.success, false, "Non-ok API response must fail closed");

    // Empty check runs
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({ check_runs: [] }),
    })) as any;
    assert.strictEqual((await client.getCheckStatus("sha1")).success, false, "Empty check runs must fail closed");

    // Completed passing run with required checks (Build and Test, SonarCloud Code Analysis)
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "success", name: "SonarCloud Code Analysis" },
          { id: 2, status: "completed", conclusion: "success", name: "Build and Test" },
        ],
      }),
    })) as any;
    const passStatus = await client.getCheckStatus("sha1");
    assert.strictEqual(passStatus.completed, true);
    assert.strictEqual(passStatus.success, true);
    assert.strictEqual(passStatus.sonarGate, "OK");
    assert.strictEqual(passStatus.ci, "pass");

    // Build and Test success but SonarCloud Code Analysis in progress
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "success", name: "Build and Test" },
          { id: 2, status: "in_progress", name: "SonarCloud Code Analysis" },
        ],
      }),
    })) as any;
    const sonarInProgress = await client.getCheckStatus("sha1");
    assert.strictEqual(sonarInProgress.completed, false);
    assert.strictEqual(sonarInProgress.success, false);
    assert.strictEqual(sonarInProgress.ci, "pass");
    assert.strictEqual(sonarInProgress.sonarGate, "pending");

    // SonarQube Cloud Scan success but SonarCloud Code Analysis failure
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "success", name: "Build and Test" },
          { id: 2, status: "completed", conclusion: "success", name: "SonarQube Cloud Scan" },
          { id: 3, status: "completed", conclusion: "failure", name: "SonarCloud Code Analysis" },
        ],
      }),
    })) as any;
    const sonarCloudFail = await client.getCheckStatus("sha1");
    assert.strictEqual(sonarCloudFail.completed, true);
    assert.strictEqual(sonarCloudFail.success, false);
    assert.strictEqual(sonarCloudFail.sonarGate, "ERROR");

    // Both required checks success, other non-required checks still running
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "success", name: "Build and Test" },
          { id: 2, status: "completed", conclusion: "success", name: "SonarCloud Code Analysis" },
          { id: 3, status: "in_progress", name: "Optional Linter" },
        ],
      }),
    })) as any;
    const otherRunning = await client.getCheckStatus("sha1");
    assert.strictEqual(otherRunning.completed, true);
    assert.strictEqual(otherRunning.success, true);

    // Build and Test failure
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "failure", name: "Build and Test" },
          { id: 2, status: "completed", conclusion: "success", name: "SonarCloud Code Analysis" },
        ],
      }),
    })) as any;
    const buildFail = await client.getCheckStatus("sha1");
    assert.strictEqual(buildFail.completed, true);
    assert.strictEqual(buildFail.success, false);
    assert.strictEqual(buildFail.ci, "fail");

    // Two Build and Test runs, older failed (id 1) and newer passed (id 2)
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "failure", name: "Build and Test" },
          { id: 2, status: "completed", conclusion: "success", name: "Build and Test" },
          { id: 3, status: "completed", conclusion: "success", name: "SonarCloud Code Analysis" },
        ],
      }),
    })) as any;
    const rerunPass = await client.getCheckStatus("sha1");
    assert.strictEqual(rerunPass.completed, true);
    assert.strictEqual(rerunPass.success, true);

    // CREW_REQUIRED_CHECKS=Build and Test makes Sonar check optional
    const customConfig = loadCrewConfig({ CREW_REQUIRED_CHECKS: "Build and Test" });
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { id: 1, status: "completed", conclusion: "success", name: "Build and Test" },
          { id: 2, status: "in_progress", name: "SonarCloud Code Analysis" },
        ],
      }),
    })) as any;
    const optionalSonar = await client.getCheckStatus("sha1", customConfig.requiredChecks);
    assert.strictEqual(optionalSonar.completed, true);
    assert.strictEqual(optionalSonar.success, true);

    // Fetch exception
    globalThis.fetch = (async () => {
      throw new Error("fail");
    }) as any;
    assert.strictEqual((await client.getCheckStatus("sha1")).success, false, "Fetch exception must fail closed");

    globalThis.fetch = origFetch;
  });

  it("handles mergePullRequest with or without repository and fetch outcomes", async () => {
    const noRepoClient = new DefaultGitHubClient();
    assert.strictEqual(await noRepoClient.mergePullRequest(1), false);

    const client = new DefaultGitHubClient("token", "owner/repo");

    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({ merged: true }),
    })) as any;
    assert.strictEqual(await client.mergePullRequest(1), true);

    globalThis.fetch = (async () => ({
      ok: false,
    })) as any;
    assert.strictEqual(await client.mergePullRequest(1), false);

    globalThis.fetch = (async () => {
      throw new Error("fail");
    }) as any;
    assert.strictEqual(await client.mergePullRequest(1), false);

    globalThis.fetch = origFetch;
  });
});
