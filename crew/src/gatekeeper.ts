import * as fs from "fs";
import * as path from "path";
import { createHash } from "crypto";
import { execFileSync } from "child_process";
import { CrewConfig } from "./config.js";
import { RunLog } from "./runlog.js";
import { CheckpointStore } from "./store.js";

export interface GitHubPullRequest {
  number: number;
  headSha: string;
  state: string;
  htmlUrl?: string;
}

export interface CheckStatusResult {
  completed: boolean;
  success: boolean;
  sonarGate: "OK" | "ERROR" | "pending";
  ci: "pass" | "fail" | "pending";
  details?: string;
}

export interface PrRecord {
  schemaVersion: 1;
  file: string;
  branch: string;
  prNumber: number;
  keys: string[];
  checks: { ci: "pass" | "fail" | "pending"; sonarGate: "OK" | "ERROR" | "pending" };
  result: "merged" | "blocked" | "waiting";
}

export interface GitHubClient {
  findOpenPullRequest(branch: string): Promise<GitHubPullRequest | null>;
  createPullRequest(branch: string, title: string, body: string): Promise<GitHubPullRequest>;
  getCheckStatus(ref: string, requiredChecks?: string[]): Promise<CheckStatusResult>;
  mergePullRequest(prNumber: number): Promise<boolean>;
}

export class DefaultGitHubClient implements GitHubClient {
  private token?: string;
  private repository?: string;
  private requiredChecks?: string[];

  constructor(token?: string, repository?: string, requiredChecks?: string[]) {
    this.token = token;
    this.repository = repository;
    this.requiredChecks = requiredChecks;
  }

  private get headers(): Record<string, string> {
    const h: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "test-gap-crew-gatekeeper",
    };
    if (this.token) {
      h.Authorization = `Bearer ${this.token}`;
    }
    return h;
  }

  async findOpenPullRequest(branch: string): Promise<GitHubPullRequest | null> {
    if (!this.repository) return null;
    const [owner, repo] = this.repository.split("/");
    if (!owner || !repo) return null;

    const url = `https://api.github.com/repos/${owner}/${repo}/pulls?head=${owner}:${branch}&state=open`;
    try {
      const res = await fetch(url, { headers: this.headers });
      if (!res.ok) return null;
      const data = (await res.json()) as any[];
      if (Array.isArray(data) && data.length > 0) {
        const pr = data[0];
        return {
          number: pr.number,
          headSha: pr.head?.sha || "",
          state: pr.state,
          htmlUrl: pr.html_url,
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  async createPullRequest(
    branch: string,
    title: string,
    body: string
  ): Promise<GitHubPullRequest> {
    if (!this.repository) {
      const dummyNumber = Math.floor(Math.random() * 1000) + 1;
      return {
        number: dummyNumber,
        headSha: `sha-${dummyNumber}`,
        state: "open",
        htmlUrl: `https://github.com/example/repo/pull/${dummyNumber}`,
      };
    }
    const [owner, repo] = this.repository.split("/");
    const url = `https://api.github.com/repos/${owner}/${repo}/pulls`;
    const res = await fetch(url, {
      method: "POST",
      headers: { ...this.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        head: branch,
        base: "main",
        body,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to create PR (${res.status}): ${errText}`);
    }

    const pr = (await res.json()) as any;
    return {
      number: pr.number,
      headSha: pr.head?.sha || "",
      state: pr.state,
      htmlUrl: pr.html_url,
    };
  }

  async getCheckStatus(
    ref: string,
    requiredChecksOverride?: string[]
  ): Promise<CheckStatusResult> {
    const pendingResult: CheckStatusResult = {
      completed: false,
      success: false,
      ci: "pending",
      sonarGate: "pending",
    };

    if (!this.repository) return pendingResult;
    const [owner, repo] = this.repository.split("/");
    if (!owner || !repo) return pendingResult;

    const url = `https://api.github.com/repos/${owner}/${repo}/commits/${ref}/check-runs?per_page=100`;
    try {
      const res = await fetch(url, { headers: this.headers });
      if (!res.ok) return pendingResult;

      const data = (await res.json()) as { check_runs: any[] };
      const runs = data.check_runs || [];
      if (runs.length === 0) return pendingResult;

      const reqChecks =
        requiredChecksOverride ||
        this.requiredChecks ||
        ["Build and Test", "SonarCloud Code Analysis"];

      const failureConclusions = new Set([
        "failure",
        "cancelled",
        "timed_out",
        "action_required",
        "stale",
      ]);

      let allCompleted = true;
      let allSuccess = true;

      let ci: "pass" | "fail" | "pending" = "pass";
      let sonarGate: "OK" | "ERROR" | "pending" = "OK";

      let hasNonSonarRequired = false;
      let hasSonarRequired = false;

      for (const reqName of reqChecks) {
        const isSonar = reqName.toLowerCase().includes("sonar");
        if (isSonar) {
          hasSonarRequired = true;
        } else {
          hasNonSonarRequired = true;
        }

        const matchingRuns = runs.filter(
          (r: any) => (r.name || "").trim() === reqName.trim()
        );

        if (matchingRuns.length === 0) {
          allCompleted = false;
          allSuccess = false;
          if (isSonar) {
            sonarGate = "pending";
          } else {
            ci = "pending";
          }
          continue;
        }

        // Use the newest run of this check (highest id).
        const runId = (r: any): number =>
          typeof r.id === "number" ? r.id : Number.parseInt(String(r.id), 10) || 0;
        let targetRun: any = matchingRuns[0];
        for (const candidate of matchingRuns) {
          if (runId(candidate) >= runId(targetRun)) targetRun = candidate;
        }

        const status = targetRun.status;
        const conclusion = (targetRun.conclusion || "").toLowerCase();

        if (status !== "completed") {
          allCompleted = false;
          allSuccess = false;
          if (isSonar) {
            if (sonarGate !== "ERROR") sonarGate = "pending";
          } else {
            if (ci !== "fail") ci = "pending";
          }
        } else if (conclusion === "success") {
          // Passed this required check
        } else if (failureConclusions.has(conclusion)) {
          allSuccess = false;
          if (isSonar) {
            sonarGate = "ERROR";
          } else {
            ci = "fail";
          }
        } else {
          allSuccess = false;
          if (isSonar) {
            if (sonarGate !== "ERROR") sonarGate = "pending";
          } else {
            if (ci !== "fail") ci = "pending";
          }
        }
      }

      if (!hasNonSonarRequired) {
        ci = "pass";
      }
      if (!hasSonarRequired) {
        sonarGate = "OK";
      }

      const completed = allCompleted;
      const success = allCompleted && allSuccess;

      return { completed, success, ci, sonarGate };
    } catch {
      return pendingResult;
    }
  }

  async mergePullRequest(prNumber: number): Promise<boolean> {
    if (!this.repository) return false;
    const [owner, repo] = this.repository.split("/");
    const url = `https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}/merge`;
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { ...this.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ merge_method: "squash" }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { merged: boolean };
      return data.merged === true;
    } catch {
      return false;
    }
  }
}

export interface GatekeeperOptions {
  cwd?: string;
  nightId: string;
  store: CheckpointStore;
  runLog: RunLog;
  config: CrewConfig;
  githubClient?: GitHubClient;
  gitRunner?: (args: string[], env?: Record<string, string>) => Promise<string>;
  maxWaitMs?: number;
  pollIntervalMs?: number;
}

function redactToken(msg: string, token?: string): string {
  if (!token) return msg;
  let result = msg.replaceAll(token, "[redacted]");
  const b64 = Buffer.from(`x-access-token:${token}`).toString("base64");
  result = result.replaceAll(b64, "[redacted]");
  return result;
}

export function generateFileSlug(file: string): string {
  return file.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function computeBranchName(nightId: string, fileSlug: string, keys: string[]): string {
  const sorted = [...keys].sort((a, b) => a.localeCompare(b));
  const hash = createHash("sha256").update(sorted.join("\n")).digest("hex").slice(0, 8);
  return `night/${nightId}/${fileSlug}-${hash}`;
}

export async function runGatekeeper(options: GatekeeperOptions): Promise<PrRecord[]> {
  const cwd = options.cwd || process.cwd();
  const githubClient =
    options.githubClient ||
    new DefaultGitHubClient(
      options.config.githubToken,
      options.config.githubRepository,
      options.config.requiredChecks
    );
  const isTest = Boolean(process.env.NODE_TEST_CONTEXT);
  const maxWaitMs = options.maxWaitMs ?? (isTest ? 0 : 30 * 60 * 1000);
  const pollIntervalMs = options.pollIntervalMs ?? (isTest ? 0 : 2 * 60 * 1000);

  const runGit = async (args: string[], extraEnv?: Record<string, string>): Promise<string> => {
    if (options.gitRunner) {
      try {
        return await options.gitRunner(args, extraEnv);
      } catch (e: any) {
        throw new Error(
          redactToken(
            `git command failed: ${args.join(" ")}: ${e?.message || String(e)}`,
            options.config.githubToken
          )
        );
      }
    }
    try {
      return execFileSync("git", args, {
        cwd,
        encoding: "utf-8",
        env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
      });
    } catch (e: any) {
      const stderr = e.stderr || e.stdout || e.message || String(e);
      throw new Error(
        redactToken(
          `git command failed: ${args.join(" ")}: ${stderr}`,
          options.config.githubToken
        )
      );
    }
  };

  let pushEnv: Record<string, string> | undefined;
  if (options.config.githubToken) {
    const b64Token = Buffer.from(`x-access-token:${options.config.githubToken}`).toString("base64");
    pushEnv = {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
      GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${b64Token}`,
    };
  }

  const allRecords = Object.values(options.store.getAll()) as any[];
  const prRecords: PrRecord[] = [];

  // 1. Group accepted / in_pr keys by source file
  const acceptedByFile = new Map<string, any[]>();
  const possibleBugRecords: any[] = [];

  for (const rec of allRecords) {
    if (rec.state === "accepted" || rec.state === "in_pr") {
      if (!rec.testFile) {
        options.runLog.append({
          agent: "gatekeeper",
          event: "blocked",
          key: rec.key,
          state: "pr_blocked",
          detail: { reason: "no_test_file" },
        });
        options.store.set(rec.key, {
          ...rec,
          state: "pr_blocked",
          updatedAt: new Date().toISOString(),
        });
        continue;
      }
      const srcFile = (rec.file || rec.verdict?.file || "src/unknown.ts") as string;
      if (!acceptedByFile.has(srcFile)) {
        acceptedByFile.set(srcFile, []);
      }
      acceptedByFile.get(srcFile)!.push(rec);
    } else if (rec.state === "possible_bug") {
      possibleBugRecords.push(rec);
    }
  }

  // Process accepted keys by source file
  for (const [file, recs] of acceptedByFile.entries()) {
    // Check if all keys in group are already merged or blocked
    const unhandled = recs.filter(
      (r) => r.state !== "merged" && r.state !== "pr_blocked"
    );
    if (unhandled.length === 0) {
      continue;
    }

    const keys = recs.map((r) => r.key as string);
    const fileSlug = generateFileSlug(file);
    const branch = computeBranchName(options.nightId, fileSlug, keys);

    // Commit test files to branch
    const testFiles = Array.from(
      new Set(recs.map((r) => r.testFile).filter(Boolean))
    ) as string[];

    try {
      await runGit(["checkout", "-B", branch]);
      let addedCount = 0;
      for (const rec of recs) {
        if (rec.acceptedTest?.content !== undefined && rec.acceptedTest?.path) {
          const fullTestPath = path.resolve(cwd, rec.acceptedTest.path);
          fs.mkdirSync(path.dirname(fullTestPath), { recursive: true });
          fs.writeFileSync(fullTestPath, rec.acceptedTest.content, "utf-8");
        }
      }
      for (const tf of testFiles) {
        if (fs.existsSync(path.resolve(cwd, tf))) {
          await runGit(["add", tf]);
          addedCount++;
        }
      }

      if (addedCount === 0) {
        for (const key of keys) {
          const curr = options.store.get(key) || { key, mutantId: key, state: "pr_blocked", updatedAt: new Date().toISOString() };
          options.store.set(key, {
            ...curr,
            state: "pr_blocked",
            updatedAt: new Date().toISOString(),
          });
          options.runLog.append({
            agent: "gatekeeper",
            event: "blocked",
            key,
            state: "pr_blocked",
            detail: { reason: "no_files_added" },
          });
        }
        await runGit(["checkout", "main"]).catch(() => {});
        continue;
      }

      await runGit(["commit", "-m", `Add accepted tests for ${file}`]);
      await runGit(["push", "-u", "origin", branch], pushEnv);
      await runGit(["checkout", "main"]);

      // Find or create PR
      let pr = await githubClient.findOpenPullRequest(branch);
      if (!pr) {
        pr = await githubClient.createPullRequest(
          branch,
          `[Night Shift] Accepted tests for ${file}`,
          `Automated PR containing accepted tests for \`${file}\` generated during night \`${options.nightId}\`.`
        );
      }

      options.runLog.append({
        agent: "gatekeeper",
        event: "pr_updated",
        detail: { file, branch, prNumber: pr.number, keys },
      });

      for (const key of keys) {
        const curr = options.store.get(key) || { key, mutantId: key, state: "in_pr", updatedAt: new Date().toISOString() };
        options.store.set(key, {
          ...curr,
          key,
          mutantId: curr.mutantId || key,
          state: "in_pr",
          updatedAt: new Date().toISOString(),
        });
      }

      // Wait loop for PR checks
      const startTime = Date.now();
      let finalResult: "merged" | "blocked" | "waiting" = "waiting";
      let finalChecks: { ci: "pass" | "fail" | "pending"; sonarGate: "OK" | "ERROR" | "pending" } = {
        ci: "pending",
        sonarGate: "pending",
      };

      while (true) {
        const status = await githubClient.getCheckStatus(
          pr.headSha,
          options.config.requiredChecks
        );
        finalChecks = { ci: status.ci, sonarGate: status.sonarGate };

        // The checks are green for pr.headSha. Merge only if the PR still points at that SHA.
        let headStillGreen = false;
        if (status.completed && status.success) {
          const currentPr = await githubClient.findOpenPullRequest(branch);
          if (currentPr && currentPr.headSha === pr.headSha) {
            headStillGreen = true;
          } else if (currentPr) {
            // New commits arrived: check the new head on the next round, after the wait below.
            pr = currentPr;
          }
        }

        if (headStillGreen) {
          const merged = await githubClient.mergePullRequest(pr.number);
          if (merged) {
            finalResult = "merged";
            for (const key of keys) {
              const curr = options.store.get(key) || { key, mutantId: key, state: "merged", updatedAt: new Date().toISOString() };
              options.store.set(key, {
                ...curr,
                key,
                mutantId: curr.mutantId || key,
                state: "merged",
                updatedAt: new Date().toISOString(),
              });
              options.runLog.append({
                agent: "gatekeeper",
                event: "merged",
                key,
                state: "merged",
                detail: { prNumber: pr.number, branch },
              });
            }
            break;
          }
        }

        if (status.ci === "fail" || status.sonarGate === "ERROR") {
          finalResult = "blocked";
          for (const key of keys) {
            const curr = options.store.get(key) || { key, mutantId: key, state: "pr_blocked", updatedAt: new Date().toISOString() };
            options.store.set(key, {
              ...curr,
              key,
              mutantId: curr.mutantId || key,
              state: "pr_blocked",
              updatedAt: new Date().toISOString(),
            });
            options.runLog.append({
              agent: "gatekeeper",
              event: "blocked",
              key,
              state: "pr_blocked",
              detail: { prNumber: pr.number, branch, reason: "checks_failed" },
            });
          }
          break;
        }

        const elapsed = Date.now() - startTime;
        if (elapsed >= maxWaitMs || pollIntervalMs === 0) {
          finalResult = "waiting";
          options.runLog.append({
            agent: "gatekeeper",
            event: "blocked",
            state: "in_pr",
            detail: { prNumber: pr.number, branch, reason: "wait_timeout", message: "checks did not finish in time" },
          });
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }

      prRecords.push({
        schemaVersion: 1,
        file,
        branch,
        prNumber: pr.number,
        keys,
        checks: finalChecks,
        result: finalResult,
      });
    } catch (err: any) {
      await runGit(["checkout", "main"]).catch(() => {});
      const message = redactToken(
        String(err?.message || err).slice(0, 500),
        options.config.githubToken
      );
      for (const key of keys) {
        const curr = options.store.get(key) || { key, mutantId: key, state: "pr_blocked", updatedAt: new Date().toISOString() };
        options.store.set(key, {
          ...curr,
          state: "pr_blocked",
          updatedAt: new Date().toISOString(),
        });
        options.runLog.append({
          agent: "gatekeeper",
          event: "blocked",
          key,
          state: "pr_blocked",
          detail: { branch, reason: "gatekeeper_error", message },
        });
      }
      prRecords.push({
        schemaVersion: 1,
        file,
        branch,
        prNumber: 0,
        keys,
        checks: { ci: "pending", sonarGate: "pending" },
        result: "blocked",
      });
      continue;
    }
  }

  // Handle possible_bug records
  if (possibleBugRecords.length > 0) {
    const keys = possibleBugRecords.map((r) => r.key as string);
    const branch = computeBranchName(options.nightId, "possible-bugs", keys);
    const testFiles = Array.from(
      new Set(possibleBugRecords.map((r) => r.testFile).filter(Boolean))
    ) as string[];

    try {
      await runGit(["checkout", "-B", branch]);
      let addedCount = 0;
      for (const rec of possibleBugRecords) {
        if (rec.acceptedTest?.content !== undefined && rec.acceptedTest?.path) {
          const fullTestPath = path.resolve(cwd, rec.acceptedTest.path);
          fs.mkdirSync(path.dirname(fullTestPath), { recursive: true });
          fs.writeFileSync(fullTestPath, rec.acceptedTest.content, "utf-8");
        }
      }
      for (const tf of testFiles) {
        if (fs.existsSync(path.resolve(cwd, tf))) {
          await runGit(["add", tf]);
          addedCount++;
        }
      }
      if (addedCount > 0) {
        await runGit(["commit", "-m", `Add possible_bug tests for night ${options.nightId}`]);
        await runGit(["push", "-u", "origin", branch], pushEnv);
        await runGit(["checkout", "main"]);

        let pr = await githubClient.findOpenPullRequest(branch);
        if (!pr) {
          pr = await githubClient.createPullRequest(
            branch,
            `[Possible Bug] Night ${options.nightId}`,
            `Automated PR holding possible bug tests for night \`${options.nightId}\`. This PR is intended for maintainer review and will not be auto-merged.`
          );
        }

        options.runLog.append({
          agent: "gatekeeper",
          event: "pr_updated",
          detail: { file: "possible-bugs", branch, prNumber: pr.number, keys },
        });

        prRecords.push({
          schemaVersion: 1,
          file: "possible-bugs",
          branch,
          prNumber: pr.number,
          keys,
          checks: { ci: "pending", sonarGate: "pending" },
          result: "blocked",
        });
      } else {
        await runGit(["checkout", "main"]).catch(() => {});
      }
    } catch {
      await runGit(["checkout", "main"]).catch(() => {});
    }
  }

  // Write PR records
  const runsDir = path.join(cwd, "runs", options.nightId);
  fs.mkdirSync(runsDir, { recursive: true });
  fs.writeFileSync(
    path.join(runsDir, "pr-records.json"),
    JSON.stringify(prRecords, null, 2),
    "utf-8"
  );
  fs.writeFileSync(
    path.join(runsDir, "prs.json"),
    JSON.stringify(prRecords, null, 2),
    "utf-8"
  );

  return prRecords;
}
