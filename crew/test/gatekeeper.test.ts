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

  async getCheckStatus(ref: string): Promise<CheckStatusResult> {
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
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const fakeGithub = new FakeGitHubClient();
      fakeGithub.openPrs.set("night/test-night-gatekeeper/src-range-ts", {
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

  it("marks pr_blocked after the wait limit", async () => {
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
      assert.strictEqual(records[0]!.result, "blocked");
      assert.strictEqual(fakeGithub.mergedPrNumbers.length, 0);
      assert.strictEqual(store.get("key1")?.state, "pr_blocked");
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
      assert.strictEqual(records[0]!.branch, "night/test-night-gatekeeper/possible-bugs");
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

  it("logs pr_blocked with reason no_test_file when accepted record has no testFile", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-test-9-"));
    try {
      const store = new CheckpointStore(path.join(tmpDir, "store.json"));
      const runLog = new RunLog({ runsDir: tmpDir, nightId });
      const config = loadCrewConfig({ GITHUB_TOKEN: "token", GITHUB_REPOSITORY: "owner/repo" });

      store.set("key1", {
        key: "key1",
        mutantId: "m1",
        file: "src/range.ts",
        // testFile missing
        state: "accepted",
        updatedAt: new Date().toISOString(),
      });

      const gitCalls: string[][] = [];
      const gitRunner = async (args: string[]) => {
        gitCalls.push(args);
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

      assert.strictEqual(records.length, 0);
      assert.strictEqual(store.get("key1")?.state, "pr_blocked");
      assert.strictEqual(gitCalls.length, 0, "No git commands should be run");

      const logRecords = runLog.readRecords();
      const blockedRec = logRecords.find((r) => r.agent === "gatekeeper" && r.event === "blocked");
      assert.ok(blockedRec, "Blocked record should be logged");
      assert.strictEqual(blockedRec.detail?.reason, "no_test_file");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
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
    assert.strictEqual(statusNoRepo.success, true);

    const client = new DefaultGitHubClient("token", "owner/repo");

    // Non-ok fetch
    globalThis.fetch = (async () => ({ ok: false })) as any;
    const statusFailFetch = await client.getCheckStatus("sha1");
    assert.strictEqual(statusFailFetch.success, true);

    // Empty check runs
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({ check_runs: [] }),
    })) as any;
    assert.strictEqual((await client.getCheckStatus("sha1")).success, true);

    // Completed passing run with sonar
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { status: "completed", conclusion: "success", name: "SonarQube" },
          { status: "completed", conclusion: "success", name: "CI" },
        ],
      }),
    })) as any;
    const passStatus = await client.getCheckStatus("sha1");
    assert.strictEqual(passStatus.completed, true);
    assert.strictEqual(passStatus.success, true);
    assert.strictEqual(passStatus.sonarGate, "OK");
    assert.strictEqual(passStatus.ci, "pass");

    // Pending and failed sonar / CI runs
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { status: "in_progress", name: "SonarQube" },
          { status: "completed", conclusion: "failure", name: "CI" },
        ],
      }),
    })) as any;
    const failStatus = await client.getCheckStatus("sha1");
    assert.strictEqual(failStatus.completed, false);
    assert.strictEqual(failStatus.success, false);
    assert.strictEqual(failStatus.sonarGate, "pending");
    assert.strictEqual(failStatus.ci, "fail");

    // Sonar error
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        check_runs: [
          { status: "completed", conclusion: "failure", name: "sonar" },
        ],
      }),
    })) as any;
    const sonarFailStatus = await client.getCheckStatus("sha1");
    assert.strictEqual(sonarFailStatus.sonarGate, "ERROR");

    // Fetch exception
    globalThis.fetch = (async () => {
      throw new Error("fail");
    }) as any;
    assert.strictEqual((await client.getCheckStatus("sha1")).success, true);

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
