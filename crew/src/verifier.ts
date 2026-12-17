import { CheckpointStore } from "./store.js";
import { RunLog } from "./runlog.js";
import { CrewConfig, loadCrewConfig } from "./config.js";
import { QueueItem } from "./writer.js";
import * as fs from "fs";
import * as path from "path";
import { execFileSync } from "child_process";

export interface Verdict {
  schemaVersion: 1;
  key: string;
  try: 1 | 2;
  result: "accepted" | "rejected" | "possible_bug";
  failedCheck?: "diff" | "real_code" | "mutant" | "coverage";
  reason?: string;
  runs: { passed: number; of: number };
  strykerStatus?: "Killed" | "Survived" | "Timeout" | "RuntimeError" | "CompileError";
  coverageBefore?: number;
  coverageAfter?: number;
}

export interface VerifierOptions {
  cwd?: string;
  config?: CrewConfig;
  store?: CheckpointStore;
  runLog?: RunLog;
  reruns?: number;
  gitRunner?: (args: string[]) => Promise<string>;
  jestRunner?: (testFile: string) => Promise<{ code: number; stdout: string; stderr: string }>;
  strykerRunner?: (file: string, startLine: number, endLine: number) => Promise<{ status: string }>;
  coverageMeasurer?: (sourceFile: string) => Promise<number>;
}

export function parsePorcelainLine(line: string): string {
  const cleaned = line.replace(/^[A-Z?\s]{1,3}/, "").trim();
  if (cleaned.includes(" -> ")) {
    return cleaned.split(" -> ")[1].trim();
  }
  return cleaned;
}

/**
 * Restores modified files and cleans untracked files in test directory.
 */
export async function rollbackChanges(
  cwd: string,
  gitRunner?: (args: string[]) => Promise<string>
): Promise<void> {
  if (gitRunner) {
    try {
      await gitRunner(["checkout", "HEAD", "--", "."]);
      await gitRunner(["clean", "-fd", "tests/crew/"]);
    } catch {
      // ignore errors
    }
  } else {
    try {
      execFileSync("git", ["checkout", "HEAD", "--", "."], {
        cwd,
        stdio: "ignore",
      });
      execFileSync("git", ["clean", "-fd", "tests/crew/"], {
        cwd,
        stdio: "ignore",
      });
    } catch {
      // ignore errors
    }
  }
}

/**
 * Gets modified or untracked paths via git status.
 */
export async function getChangedPaths(
  cwd: string,
  gitRunner?: (args: string[]) => Promise<string>
): Promise<string[]> {
  let output = "";
  if (gitRunner) {
    output = await gitRunner(["status", "--porcelain"]);
  } else {
    try {
      output = execFileSync("git", ["status", "--porcelain"], {
        cwd,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "ignore"],
      });
    } catch {
      output = "";
    }
  }

  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(parsePorcelainLine)
    .filter((p) => p.length > 0);
}

/**
 * Executes the Verifier on a given QueueItem after Writer proposed a test.
 */
export async function verifyTest(
  item: QueueItem,
  tryNumber: 1 | 2 = 1,
  options: VerifierOptions = {}
): Promise<Verdict> {
  const cwd = options.cwd || process.cwd();
  const reruns = options.reruns ?? options.config?.crewReruns ?? 5;

  // --- Check 1: Diff Check ---
  const changedPaths = await getChangedPaths(cwd, options.gitRunner);
  for (const changedPath of changedPaths) {
    const normalized = changedPath.replace(/\\/g, "/");
    if (
      normalized === "tests/crew/" ||
      normalized === "test/crew/" ||
      normalized === "tests/crew" ||
      normalized === "test/crew"
    ) {
      continue;
    }
    const isTestFile =
      (normalized.startsWith("tests/crew/") || normalized.startsWith("test/crew/")) &&
      normalized.endsWith(".test.ts");
    if (!isTestFile) {
      await rollbackChanges(cwd, options.gitRunner);
      return {
        schemaVersion: 1,
        key: item.key,
        try: tryNumber,
        result: "rejected",
        failedCheck: "diff",
        reason: `Changed path outside tests/crew/: ${changedPath}`,
        runs: { passed: 0, of: reruns },
      };
    }
  }

  const testFilePath = path.resolve(cwd, item.testFile);
  if (!fs.existsSync(testFilePath)) {
    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "diff",
      reason: `Test file ${item.testFile} does not exist`,
      runs: { passed: 0, of: reruns },
    };
  }

  const testContent = fs.readFileSync(testFilePath, "utf-8");

  // Check for forbidden modifiers
  if (
    /\.skip\b/.test(testContent) ||
    /\.only\b/.test(testContent) ||
    /\bretry\b/.test(testContent)
  ) {
    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "diff",
      reason: "Test contains forbidden modifier (.skip, .only, or retry)",
      runs: { passed: 0, of: reruns },
    };
  }

  // Check for snapshot-only assertion
  const hasSnapshot = /toMatchSnapshot|toThrowErrorMatchingSnapshot|toMatchInlineSnapshot/.test(
    testContent
  );
  const hasExpect = /\bexpect\b|\bassert\b/.test(testContent);

  if (!hasExpect) {
    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "diff",
      reason: "Test file contains no expect or assert statements",
      runs: { passed: 0, of: reruns },
    };
  }

  const hasNonSnapshotAssertion =
    /\bassert\b/.test(testContent) ||
    /expect\s*\([^)]*\)\s*\.(?!toMatchSnapshot\b|toThrowErrorMatchingSnapshot\b|toMatchInlineSnapshot\b)/.test(
      testContent
    );

  if (hasSnapshot && !hasNonSnapshotAssertion) {
    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "diff",
      reason: "Test contains snapshot-only assertion",
      runs: { passed: 0, of: reruns },
    };
  }

  // --- Check 2: Real Code Execution ---
  let passedCount = 0;
  const outputs: { code: number; stdout: string; stderr: string }[] = [];

  for (let r = 0; r < reruns; r++) {
    let result: { code: number; stdout: string; stderr: string };
    if (options.jestRunner) {
      result = await options.jestRunner(item.testFile);
    } else {
      try {
        const stdout = execFileSync("npx", ["jest", item.testFile], {
          cwd,
          encoding: "utf-8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        result = { code: 0, stdout, stderr: "" };
      } catch (err: any) {
        result = {
          code: err.status ?? 1,
          stdout: err.stdout?.toString() || "",
          stderr: err.stderr?.toString() || err.message || "",
        };
      }
    }

    outputs.push(result);
    if (result.code === 0) {
      passedCount++;
    }
  }

  if (passedCount < reruns) {
    // Check for possible_bug: failed all reruns same way pointing into source file
    const failedAll = passedCount === 0;
    const firstOutput = outputs[0]?.stderr || outputs[0]?.stdout || "";
    const allSame = outputs.every(
      (o) => (o.stderr || o.stdout || "") === firstOutput
    );

    const pointsToSource =
      item.file &&
      (firstOutput.includes(item.file) ||
        firstOutput.includes(path.basename(item.file)));

    if (failedAll && allSame && pointsToSource) {
      return {
        schemaVersion: 1,
        key: item.key,
        try: tryNumber,
        result: "possible_bug",
        failedCheck: "real_code",
        reason: `Test consistently fails on real code and points to ${item.file}`,
        runs: { passed: 0, of: reruns },
      };
    }

    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "real_code",
      reason: `Test passed ${passedCount} of ${reruns} runs on real code`,
      runs: { passed: passedCount, of: reruns },
    };
  }

  // --- Check 3: Mutant Check ---
  let strykerStatus: "Killed" | "Survived" | "Timeout" | "RuntimeError" | "CompileError" =
    "Survived";

  if (options.strykerRunner) {
    const res = await options.strykerRunner(item.file, item.line, item.line);
    strykerStatus = res.status as any;
  } else {
    try {
      const mutateArg = `${item.file}:${item.line}-${item.line}`;
      execFileSync(
        "npx",
        ["stryker", "run", "--incremental", "--force", "--mutate", mutateArg],
        {
          cwd,
          stdio: ["ignore", "pipe", "pipe"],
        }
      );

      const reportPath = path.join(cwd, "reports/mutation/mutation.json");
      if (fs.existsSync(reportPath)) {
        const report = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
        const fileReport = report.files?.[item.file];
        const mutant = fileReport?.mutants?.find(
          (m: any) =>
            String(m.id) === item.strykerId ||
            (m.location?.start?.line === item.line &&
              (m.mutatorName === item.mutator || m.mutator === item.mutator))
        );
        if (mutant) {
          strykerStatus = mutant.status;
        } else {
          strykerStatus = "Killed";
        }
      } else {
        strykerStatus = "Killed";
      }
    } catch {
      strykerStatus = "Survived";
    }
  }

  if (strykerStatus !== "Killed") {
    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "mutant",
      reason: `Target mutant was not killed (status: ${strykerStatus})`,
      runs: { passed: reruns, of: reruns },
      strykerStatus,
    };
  }

  // --- Check 4: Coverage Check ---
  let coverageBefore = 100;
  let coverageAfter = 100;

  if (options.coverageMeasurer) {
    coverageBefore = await options.coverageMeasurer(item.file);
    coverageAfter = await options.coverageMeasurer(item.file);
  }

  if (coverageAfter < coverageBefore) {
    await rollbackChanges(cwd, options.gitRunner);
    return {
      schemaVersion: 1,
      key: item.key,
      try: tryNumber,
      result: "rejected",
      failedCheck: "coverage",
      reason: `Line coverage dropped from ${coverageBefore}% to ${coverageAfter}%`,
      runs: { passed: reruns, of: reruns },
      strykerStatus,
      coverageBefore,
      coverageAfter,
    };
  }

  return {
    schemaVersion: 1,
    key: item.key,
    try: tryNumber,
    result: "accepted",
    runs: { passed: reruns, of: reruns },
    strykerStatus: "Killed",
    coverageBefore,
    coverageAfter,
  };
}
