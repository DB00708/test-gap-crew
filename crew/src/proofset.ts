import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFileSync } from "child_process";

/** git by absolute path, so a writable directory early in PATH cannot swap it. */
export const GIT_BIN = fs.existsSync("/usr/bin/git") ? "/usr/bin/git" : "git";

export interface ProofSetBugResult {
  id: string;
  changelog: string;
  file: string;
  caughtByCrew: boolean;
  caughtByOriginal: boolean;
  status: "caught" | "missed" | "error";
  failingCrewTests: number;
  error?: string;
}

export interface ProofSetResult {
  enabled: true;
  ref: string;
  generatedAt: string;
  baselineCrewPassed: boolean;
  caughtCount: number;
  totalCount: number;
  caughtByOriginalCount: number;
  details: ProofSetBugResult[];
}

export type JestRunner = (
  cwd: string,
  args: string[]
) => Promise<{ numFailedTests: number; numTotalTests: number }>;

export interface BugDefinition {
  id: string;
  changelog: string;
  file: string;
  find: string;
  replace: string;
}

export interface BugsFileContent {
  description?: string;
  bugs: BugDefinition[];
}

export const defaultJestRunner: JestRunner = async (cwd: string, args: string[]) => {
  const tmpFile = path.join(
    os.tmpdir(),
    `jest-out-${Date.now()}-${Math.random().toString(36).substring(2)}.json`
  );
  try {
    try {
      execFileSync(
        process.platform === "win32" ? "npx.cmd" : "npx",
        ["jest", ...args, "--coverage=false", "--json", `--outputFile=${tmpFile}`],
        {
          cwd,
          timeout: 600000, // 10 minutes timeout
          stdio: "ignore",
        }
      );
    } catch (execErr: any) {
      if (
        execErr?.code === "ETIMEDOUT" ||
        execErr?.signal === "SIGTERM" ||
        execErr?.signal === "SIGKILL"
      ) {
        throw new Error("Jest execution timed out");
      }
    }

    if (!fs.existsSync(tmpFile)) {
      throw new Error("Jest output file missing");
    }

    const content = fs.readFileSync(tmpFile, "utf-8");
    const json = JSON.parse(content);
    // A suite that fails to compile or load fails no single test, so count those suites too.
    const failedSuites =
      (typeof json.numRuntimeErrorTestSuites === "number" ? json.numRuntimeErrorTestSuites : 0) ||
      (json.success === false && !json.numFailedTests ? 1 : 0);
    const numFailedTests =
      (typeof json.numFailedTests === "number" ? json.numFailedTests : 0) + failedSuites;
    const numTotalTests = typeof json.numTotalTests === "number" ? json.numTotalTests : 0;
    return { numFailedTests, numTotalTests };
  } finally {
    if (fs.existsSync(tmpFile)) {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // Ignore cleanup error
      }
    }
  }
};

export async function runProofSet(options: {
  repoRoot: string;
  bugsFile?: string;
  ref?: string;
  runJest?: JestRunner;
  workDir?: string;
}): Promise<ProofSetResult> {
  const repoRoot = path.resolve(options.repoRoot);
  const ref = options.ref || "HEAD";
  const workDir = options.workDir || os.tmpdir();
  const runJest = options.runJest || defaultJestRunner;
  const bugsFilePath =
    options.bugsFile || path.join(repoRoot, "proof-set", "bugs.json");

  if (!fs.existsSync(bugsFilePath)) {
    throw new Error(`Bugs file not found at ${bugsFilePath}`);
  }

  const rawBugs = JSON.parse(fs.readFileSync(bugsFilePath, "utf-8")) as BugsFileContent;
  const bugs = rawBugs.bugs || [];

  const scratchDir = fs.mkdtempSync(
    path.join(workDir, `proof-set-${Date.now()}-`)
  );
  const targetModules = path.join(repoRoot, "node_modules");
  const scratchModules = path.join(scratchDir, "node_modules");

  try {
    // Create git worktree
    execFileSync(GIT_BIN, ["worktree", "add", "--detach", scratchDir, ref], {
      cwd: repoRoot,
      stdio: "ignore",
    });

    // Symlink node_modules
    if (fs.existsSync(targetModules) && !fs.existsSync(scratchModules)) {
      try {
        fs.symlinkSync(targetModules, scratchModules, "dir");
      } catch {
        // Symlink may fail on some systems/permissions
      }
    }

    const details: ProofSetBugResult[] = [];
    let baselineCrewPassed = true;
    let baselineError: string | undefined;

    // Baseline check
    try {
      const baselineRes = await runJest(scratchDir, ["tests/crew"]);
      if (baselineRes.numFailedTests > 0) {
        baselineCrewPassed = false;
        baselineError = `Baseline crew tests failed (${baselineRes.numFailedTests} failed tests)`;
      }
    } catch (err: any) {
      baselineCrewPassed = false;
      baselineError = `Baseline crew tests failed: ${err?.message || err}`;
    }

    if (!baselineCrewPassed) {
      for (const bug of bugs) {
        details.push({
          id: bug.id,
          changelog: bug.changelog,
          file: bug.file,
          caughtByCrew: false,
          caughtByOriginal: false,
          status: "error",
          failingCrewTests: 0,
          error: baselineError || "Baseline crew tests failed",
        });
      }

      return {
        enabled: true,
        ref,
        generatedAt: new Date().toISOString(),
        baselineCrewPassed: false,
        caughtCount: 0,
        totalCount: bugs.length,
        caughtByOriginalCount: 0,
        details,
      };
    }

    // Process each bug
    for (const bug of bugs) {
      const targetFile = path.join(scratchDir, bug.file);
      if (!fs.existsSync(targetFile)) {
        details.push({
          id: bug.id,
          changelog: bug.changelog,
          file: bug.file,
          caughtByCrew: false,
          caughtByOriginal: false,
          status: "error",
          failingCrewTests: 0,
          error: `File ${bug.file} does not exist`,
        });
        continue;
      }

      const originalContent = fs.readFileSync(targetFile, "utf-8");
      const occurrences = originalContent.split(bug.find).length - 1;

      if (occurrences !== 1) {
        details.push({
          id: bug.id,
          changelog: bug.changelog,
          file: bug.file,
          caughtByCrew: false,
          caughtByOriginal: false,
          status: "error",
          failingCrewTests: 0,
          error: `find string occurs ${occurrences} times (expected 1)`,
        });
        continue;
      }

      const modifiedContent = originalContent.replace(bug.find, () => bug.replace);
      fs.writeFileSync(targetFile, modifiedContent, "utf-8");

      let caughtByCrew = false;
      let caughtByOriginal = false;
      let failingCrewTests = 0;
      let bugError: string | undefined;

      try {
        try {
          const crewRes = await runJest(scratchDir, ["tests/crew"]);
          failingCrewTests = crewRes.numFailedTests;
          caughtByCrew = crewRes.numFailedTests > 0;
        } catch (err: any) {
          bugError = `Crew tests run failed: ${err?.message || err}`;
        }

        if (!bugError) {
          try {
            const originalRes = await runJest(scratchDir, [
              "tests",
              "--testPathIgnorePatterns",
              "tests/crew",
            ]);
            caughtByOriginal = originalRes.numFailedTests > 0;
          } catch (err: any) {
            bugError = `Original tests run failed: ${err?.message || err}`;
          }
        }
      } finally {
        fs.writeFileSync(targetFile, originalContent, "utf-8");
      }

      if (bugError) {
        details.push({
          id: bug.id,
          changelog: bug.changelog,
          file: bug.file,
          caughtByCrew: false,
          caughtByOriginal: false,
          status: "error",
          failingCrewTests: 0,
          error: bugError,
        });
      } else {
        const status = caughtByCrew ? "caught" : "missed";
        details.push({
          id: bug.id,
          changelog: bug.changelog,
          file: bug.file,
          caughtByCrew,
          caughtByOriginal,
          status,
          failingCrewTests,
        });
      }
    }

    const caughtCount = details.filter((d) => d.status === "caught").length;
    const caughtByOriginalCount = details.filter((d) => d.caughtByOriginal).length;

    return {
      enabled: true,
      ref,
      generatedAt: new Date().toISOString(),
      baselineCrewPassed: true,
      caughtCount,
      totalCount: details.length,
      caughtByOriginalCount,
      details,
    };
  } finally {
    if (fs.existsSync(scratchModules)) {
      try {
        fs.unlinkSync(scratchModules);
      } catch {
        // Ignore symlink cleanup error
      }
    }

    try {
      execFileSync(GIT_BIN, ["worktree", "remove", "--force", scratchDir], {
        cwd: repoRoot,
        stdio: "ignore",
      });
    } catch {
      try {
        fs.rmSync(scratchDir, { recursive: true, force: true });
      } catch {
        // Ignore dir removal fallback error
      }
    }
  }
}
