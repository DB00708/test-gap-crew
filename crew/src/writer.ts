import {
  CommandSubagentRunner,
  createShellSubagentProfile,
  LocalSandbox,
  Sandbox,
} from "@future-agi/omega-core";
import { execFileSync } from "child_process";
import { createHash, randomBytes } from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { isLive, formatTirionStart, formatTirionResult } from "./live.js";

export interface QueueItem {
  schemaVersion: 1;
  key: string;
  mutantId: string;
  strykerId: string;
  file: string;
  line: number;
  columnStart: number;
  columnEnd: number;
  mutator: string;
  original: string;
  replacement: string;
  status: "Survived" | "NoCoverage";
  testFile: string;
  srcSha256: string;
  testSha256: string;
  queuedAt: string;
}

export interface TirionUsage {
  turn?: {
    estimated_usd_micros?: number | null;
  };
  total?: {
    estimated_usd_micros?: number | null;
  };
}

export interface TirionResultJson {
  outcome?: {
    status?: string;
  };
  exit_code?: number;
  exit_classification?: string;
  final_text?: string;
  session_id?: string;
  usage?: TirionUsage;
}

export type WriterOutcomeStatus =
  | "proposed"
  | "no_change"
  | "failed_try"
  | "lost_connection"
  | "timed_out"
  | "config_error";

export interface WriterResult {
  status: WriterOutcomeStatus;
  exitCode: number;
  exitClassification?: string;
  finalText?: string;
  sessionId?: string;
  costUsd?: number;
  diff?: string;
  rawJson?: TirionResultJson;
  error?: string;
}

export interface WriterOptions {
  tirionBin?: string;
  timeoutS?: number;
  cwd?: string;
  env?: Record<string, string>;
  runner?: CommandSubagentRunner;
  sandbox?: Sandbox;
}

/**
 * Builds the Tirion prompt following LLD Writer prompt order.
 */
export function buildWriterPrompt(
  item: QueueItem,
  tryNumber: 1 | 2 = 1,
  rejectionReason?: string
): string {
  const parts: string[] = [
    "Rules:\n" +
      "- Edit test files only. Never edit files in src/ or any non-test file.\n" +
      "- Use the public API of the module under test.\n" +
      "- Do not use .skip, .only, retry, or snapshot-only assertions.\n" +
      "- End your response with one plain sentence naming the behavior the test checks.",
    `Test Framework: Node.js test runner (node:test) / Jest\nTest File Path: ${item.testFile}`,
    `Source File Path: ${item.file}`,
    `Mutant Details:\n- Line: ${item.line} (columns ${item.columnStart}-${item.columnEnd})\n- Mutator: ${item.mutator}\n- Original: ${item.original}\n- Replacement: ${item.replacement}`,
  ];

  if (tryNumber === 2 && rejectionReason) {
    parts.push(`Previous Attempt Rejection Reason:\n${rejectionReason}`);
  }

  return parts.join("\n\n");
}

/**
 * Checks whether item.testFile was modified or created in cwd.
 */
export function getTestFileDiff(
  testFile: string,
  initialSha256: string,
  cwd: string
): string | undefined {
  const fullPath = path.resolve(cwd, testFile);
  if (!fs.existsSync(fullPath)) {
    return undefined;
  }

  try {
    const gitDiff = execFileSync("git", ["diff", "HEAD", "--", testFile], {
      cwd,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "ignore"],
    });
    if (gitDiff.trim().length > 0) {
      return gitDiff;
    }
  } catch {
    // Git diff failed or not a git repository
  }

  try {
    const gitStatus = execFileSync(
      "git",
      ["status", "--porcelain", "--", testFile],
      {
        cwd,
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "ignore"],
      }
    );
    if (gitStatus.trim().length > 0) {
      return fs.readFileSync(fullPath, "utf-8");
    }
  } catch {
    // Git status failed
  }

  // Outside git (or when git cannot tell), count the file as changed only if
  // its hash differs from the hash taken before Tirion ran.
  const content = fs.readFileSync(fullPath, "utf-8");
  const currentSha256 = createHash("sha256").update(content).digest("hex");
  if (content.trim().length > 0 && currentSha256 !== initialSha256) {
    return content;
  }

  return undefined;
}

/**
 * Executes Tirion via Omega's CommandSubagentRunner and parses the outcome.
 */
async function runWriterImpl(
  item: QueueItem,
  tryNumber: 1 | 2 = 1,
  rejectionReason?: string,
  options: WriterOptions = {}
): Promise<WriterResult> {
  const tirionBin =
    options.tirionBin || process.env.CREW_TIRION_BIN || "tirion";
  const rawTimeout = process.env.TIRION_TIMEOUT_S || "900";
  const timeoutS = options.timeoutS ?? Number.parseInt(rawTimeout, 10);
  const cwd = options.cwd || process.cwd();
  const env = options.env ?? (process.env as Record<string, string>);

  const prompt = buildWriterPrompt(item, tryNumber, rejectionReason);

  const runner = options.runner ?? new CommandSubagentRunner();
  const sandbox = options.sandbox ?? new LocalSandbox(cwd);

  const extraTirionArgs = env.CREW_TIRION_ARGS?.trim()
    ? env.CREW_TIRION_ARGS.trim().split(/\s+/).filter(Boolean)
    : [];

  const resultFilePath = path.join(
    os.tmpdir(),
    `tirion-result-${Date.now()}-${randomBytes(8).toString("hex")}.json`
  );

  const profile = createShellSubagentProfile({
    id: "writer",
    name: "Writer",
    command: tirionBin,
    args: [
      "-p",
      prompt,
      "--format",
      "result-json",
      "--result-file",
      resultFilePath,
      "--prompt-permission-mode",
      "fail-on-ask",
      "--timeout",
      String(timeoutS),
      ...extraTirionArgs,
    ],
    cwd,
    env,
    timeoutMs: timeoutS * 1000,
  });

  const subagentResult = await runner.run({
    task: prompt,
    profile,
    sandbox,
    cwd,
    env,
    timeoutMs: timeoutS * 1000,
  });

  const exitCode = subagentResult.exitCode;
  const timedOut =
    subagentResult.timedOut ||
    subagentResult.status === "timed_out" ||
    exitCode === 130 ||
    exitCode === 143;

  if (timedOut) {
    return {
      status: "timed_out",
      exitCode: exitCode || 143,
      error: "Tirion call timed out",
    };
  }

  if (exitCode === 75) {
    return {
      status: "lost_connection",
      exitCode: 75,
      error: "Tirion provider connection lost (exit code 75)",
    };
  }

  if (exitCode === 2 || exitCode === 3) {
    return {
      status: "config_error",
      exitCode,
      error: `Tirion configuration error (exit code ${exitCode})`,
    };
  }

  let rawJson: TirionResultJson | undefined;
  if (subagentResult.stdout?.trim()) {
    try {
      rawJson = JSON.parse(subagentResult.stdout.trim()) as TirionResultJson;
    } catch {
      if (fs.existsSync(resultFilePath)) {
        try {
          const content = fs.readFileSync(resultFilePath, "utf-8").trim();
          if (content) {
            rawJson = JSON.parse(content) as TirionResultJson;
          }
        } catch {
          // ignore
        }
      }
      if (!rawJson && subagentResult.stdout) {
        const firstBrace = subagentResult.stdout.indexOf("{");
        const lastBrace = subagentResult.stdout.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          try {
            rawJson = JSON.parse(subagentResult.stdout.substring(firstBrace, lastBrace + 1)) as TirionResultJson;
          } catch {
            // ignore parse error
          }
        }
      }
    }
  } else if (fs.existsSync(resultFilePath)) {
    try {
      const content = fs.readFileSync(resultFilePath, "utf-8").trim();
      if (content) {
        rawJson = JSON.parse(content) as TirionResultJson;
      }
    } catch {
      // ignore
    }
  }

  if (fs.existsSync(resultFilePath)) {
    try {
      fs.unlinkSync(resultFilePath);
    } catch {
      // ignore
    }
  }

  let costUsd: number | undefined;
  if (typeof rawJson?.usage?.turn?.estimated_usd_micros === "number") {
    costUsd = rawJson.usage.turn.estimated_usd_micros / 1_000_000;
  } else if (typeof rawJson?.usage?.total?.estimated_usd_micros === "number") {
    costUsd = rawJson.usage.total.estimated_usd_micros / 1_000_000;
  }

  const effectiveExitCode = rawJson?.exit_code ?? exitCode;

  if (effectiveExitCode === 75) {
    return {
      status: "lost_connection",
      exitCode: 75,
      costUsd,
      rawJson,
      error: "Tirion provider connection lost",
    };
  }

  if (effectiveExitCode === 130 || effectiveExitCode === 143) {
    return {
      status: "timed_out",
      exitCode: effectiveExitCode,
      costUsd,
      rawJson,
      error: "Tirion call timed out",
    };
  }

  if (effectiveExitCode === 2 || effectiveExitCode === 3) {
    return {
      status: "config_error",
      exitCode: effectiveExitCode,
      costUsd,
      rawJson,
      error: `Tirion configuration error (exit code ${effectiveExitCode})`,
    };
  }

  if (effectiveExitCode !== 0) {
    return {
      status: "failed_try",
      exitCode: effectiveExitCode,
      exitClassification: rawJson?.exit_classification,
      finalText: rawJson?.final_text,
      sessionId: rawJson?.session_id,
      costUsd,
      rawJson,
      error:
        rawJson?.final_text ||
        subagentResult.stderr ||
        `Tirion failed with exit code ${effectiveExitCode}`,
    };
  }

  const diff = getTestFileDiff(item.testFile, item.testSha256, cwd);

  if (diff && diff.trim().length > 0) {
    return {
      status: "proposed",
      exitCode: 0,
      exitClassification: rawJson?.exit_classification || "success",
      finalText: rawJson?.final_text,
      sessionId: rawJson?.session_id,
      costUsd,
      diff,
      rawJson,
    };
  }

  return {
    status: "no_change",
    exitCode: 0,
    exitClassification: rawJson?.exit_classification,
    finalText: rawJson?.final_text,
    sessionId: rawJson?.session_id,
    costUsd,
    rawJson,
  };
}

export async function runWriter(
  item: QueueItem,
  tryNumber: 1 | 2 = 1,
  rejectionReason?: string,
  options: WriterOptions = {}
): Promise<WriterResult> {
  const env = options.env ?? (process.env as Record<string, string>);
  const live = isLive(env);
  if (live) {
    try {
      const tirionBin =
        options.tirionBin || env.CREW_TIRION_BIN || "tirion";
      const startLines = formatTirionStart(item, tryNumber, tirionBin);
      for (const line of startLines) {
        console.log(line);
      }
    } catch {
      // Ignore print errors
    }
  }

  const result = await runWriterImpl(item, tryNumber, rejectionReason, options);

  if (live) {
    try {
      const resultLines = formatTirionResult(result);
      for (const line of resultLines) {
        console.log(line);
      }
    } catch {
      // Ignore print errors
    }
  }

  return result;
}
