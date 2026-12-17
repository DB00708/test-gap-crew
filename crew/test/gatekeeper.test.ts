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
});
