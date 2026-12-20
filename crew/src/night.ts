import {
  FileOmegaDurableTaskJournalStore,
  JsonValue,
  OmegaDurableTaskJournalStore,
  runOmegaDurableTaskEpoch,
} from "@future-agi/omega-core";
import { CrewConfig, loadCrewConfig, redactConfig } from "./config.js";
import { RunLog, StepState } from "./runlog.js";
import { CheckpointStore } from "./store.js";
import { QueueItem, runWriter, WriterOptions } from "./writer.js";
import { runScout, ScoutOptions } from "./scout.js";
import { verifyTest, VerifierOptions, Verdict } from "./verifier.js";
import { runGatekeeper, GatekeeperOptions, GitHubClient, PrRecord } from "./gatekeeper.js";
import { runReporter, ReporterOptions } from "./reporter.js";
import { runProofSet, ProofSetResult, JestRunner, GIT_BIN } from "./proofset.js";
import { execFileSync } from "child_process";
import * as fs from "fs";

function redactTokens(text: string): string {
  let safe = text;
  const secrets = [
    process.env.SONAR_TOKEN,
    process.env.GITHUB_TOKEN,
    process.env.CREW_GITHUB_TOKEN,
    process.env.GEMINI_API_KEY,
    process.env.MODEL_API_KEY,
    process.env.GH_TOKEN,
  ];
  for (const secret of secrets) {
    if (secret && secret.trim().length > 0) {
      safe = safe.replaceAll(secret.trim(), "[redacted]");
    }
  }
  safe = safe.replace(/Bearer\s+[A-Za-z0-9_\-\.~+\/]+=*/gi, "Bearer [redacted]");
  return safe;
}

/** Omega journals step results as JSON; drop undefined fields and class types. */
function toJson(value: unknown): JsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as JsonValue;
}
import * as path from "path";

export interface NightOptions {
  nightId?: string;
  cwd?: string;
  config?: CrewConfig;
  store?: CheckpointStore;
  runLog?: RunLog;
  journalStore?: OmegaDurableTaskJournalStore;
  scoutOptions?: ScoutOptions;
  writerOptions?: WriterOptions;
  verifierOptions?: VerifierOptions;
  gatekeeperOptions?: Partial<GatekeeperOptions>;
  reporterOptions?: Partial<ReporterOptions>;
  proofSetOptions?: { bugsFile?: string; runJest?: JestRunner };
  proofSetRef?: string;
  runProofSetFn?: typeof runProofSet;
  githubClient?: GitHubClient;
  now?: () => number;
}

const FINAL_STATES = new Set<StepState>([
  "merged",
  "needs_you",
  "possible_bug",
  "pr_blocked",
  "skipped_cap",
  "accepted",
]);

/**
 * Calculates total USD cost from runlog step records.
 */
export function getTotalCostUsd(runLog: RunLog): number {
  const records = runLog.readRecords();
  let total = 0;
  for (const record of records) {
    if (typeof record.costUsd === "number") {
      total += record.costUsd;
    }
  }
  return total;
}

/**
 * Runs one night shift using Omega's durable task API.
 */
export async function runNight(options: NightOptions = {}): Promise<void> {
  const getTime = options.now || (() => Date.now());
  const startTime = getTime();
  const cwd = options.cwd || process.cwd();
  const config = options.config || loadCrewConfig();
  const nightId =
    options.nightId ||
    process.env.CREW_NIGHT_ID ||
    process.env.NIGHT_ID ||
    new Date().toISOString().substring(0, 10);

  const runsDir = path.join(cwd, "runs");
  const nightDir = path.join(runsDir, nightId);
  fs.mkdirSync(nightDir, { recursive: true });

  const storePath = path.join(nightDir, "store.json");
  const store = options.store || new CheckpointStore(storePath);
  const runLog = options.runLog || new RunLog({ runsDir, nightId });
  const journalPath = path.join(nightDir, "omega-journal.json");
  if (!fs.existsSync(journalPath)) {
    fs.writeFileSync(journalPath, "[]", "utf-8");
  }
  const journalStore =
    options.journalStore || new FileOmegaDurableTaskJournalStore(journalPath);

  const existingRecords = runLog.readRecords();
  const isResume = existingRecords.length > 0;

  if (!isResume) {
    runLog.append({
      agent: "runner",
      event: "night_started",
      detail: { nightId, config: redactConfig(config) },
    });
  } else {
    let skippedFinal = 0;
    let resumeKey: string | undefined;
    const itemsInStore = Object.values(store.getAll());

    for (const record of itemsInStore) {
      if (FINAL_STATES.has(record.state as StepState)) {
        skippedFinal++;
      } else if (!resumeKey) {
        resumeKey = record.key;
      }
    }

    runLog.append({
      agent: "runner",
      event: "resumed",
      detail: { skippedFinal, resumeKey },
    });
  }

  let scoutFiles: string[] | undefined = options.scoutOptions?.files;
  if (!scoutFiles) {
    const filesArgIdx = process.argv.findIndex(
      (arg) => arg === "--files" || arg.startsWith("--files=")
    );
    if (filesArgIdx !== -1) {
      const val = process.argv[filesArgIdx].includes("=")
        ? process.argv[filesArgIdx].split("=")[1]
        : process.argv[filesArgIdx + 1];
      if (val) {
        scoutFiles = val.split(",").map((s) => s.trim()).filter(Boolean);
      }
    } else if (process.env.CREW_SCOUT_FILES?.trim()) {
      scoutFiles = process.env.CREW_SCOUT_FILES.trim()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const effectiveScoutOptions: ScoutOptions = {
    store,
    runLog,
    config,
    cwd,
    ...(scoutFiles ? { files: scoutFiles } : {}),
    ...options.scoutOptions,
  };

  /** Log why the Scout failed, write the morning report, and stop this segment with exit code 1. */
  const failNightOnScout = async (errText: unknown): Promise<never> => {
    const last20Lines = redactTokens(String(errText).split("\n").slice(-20).join("\n"));
    runLog.append({
      agent: "runner",
      event: "blocked",
      detail: { reason: "scout_failed", error: last20Lines },
    });
    await runReporter({
      nightId,
      cwd,
      runLog,
      store,
      prRecords: [],
      ...options.reporterOptions,
    });
    process.exitCode = 1;
    throw new Error(`Scout failed: ${last20Lines}`);
  };

  // Determine Scout epoch and check retries (Bug 3)
  const allScoutRecords = await journalStore.list({
    taskId: `night-${nightId}`,
    stepId: "scout",
  });

  const scoutRecordByEpoch = new Map<string, any>();
  for (const rec of allScoutRecords) {
    scoutRecordByEpoch.set(rec.epochId, rec);
  }

  const maxScoutRetries = config.crewScoutMaxRetries ?? 1;
  let chosenScoutEpochId = "epoch-scout";
  let failedScoutCount = 0;
  let lastCompletedScoutEpochId: string | undefined;

  const initialScoutRec = scoutRecordByEpoch.get("epoch-scout");
  if (initialScoutRec) {
    if (initialScoutRec.status === "succeeded") {
      lastCompletedScoutEpochId = "epoch-scout";
    } else if (initialScoutRec.status === "failed") {
      failedScoutCount = 1;
      for (let r = 1; r <= maxScoutRetries + 1; r++) {
        const retryId = `epoch-scout-retry-${r}`;
        const retryRec = scoutRecordByEpoch.get(retryId);
        if (retryRec) {
          if (retryRec.status === "succeeded") {
            lastCompletedScoutEpochId = retryId;
            failedScoutCount = 0;
            break;
          } else if (retryRec.status === "failed") {
            failedScoutCount = r + 1;
          } else {
            // A retry that was still running when the segment stopped: resume it.
            chosenScoutEpochId = retryId;
            failedScoutCount = 0;
            break;
          }
        } else {
          chosenScoutEpochId = retryId;
          break;
        }
      }
    }
  }

  if (lastCompletedScoutEpochId) {
    chosenScoutEpochId = lastCompletedScoutEpochId;
  }

  if (!lastCompletedScoutEpochId && failedScoutCount > maxScoutRetries) {
    const lastFailedEpochId =
      failedScoutCount > 1
        ? `epoch-scout-retry-${failedScoutCount - 1}`
        : "epoch-scout";
    const lastRec = scoutRecordByEpoch.get(lastFailedEpochId);
    return failNightOnScout(lastRec?.error || "Scout step failed after retries");
  }

  // Omega durable step 1: Scout
  const scoutEpoch = await runOmegaDurableTaskEpoch({
    taskId: `night-${nightId}`,
    epochId: chosenScoutEpochId,
    journal: journalStore,
    takeOverStepIds: ["scout"],
    steps: [
      {
        stepId: "scout",
        stepKind: "activity",
        handler: async () => {
          const res = await runScout(effectiveScoutOptions);
          return { result: toJson(res) };
        },
      },
    ],
  });

  const scoutStep = scoutEpoch.steps.find((s) => s.stepId === "scout");
  if (!scoutStep || scoutStep.status === "failed" || !scoutStep.result) {
    return failNightOnScout(scoutStep?.error || "Scout step failed");
  }
  const rawScout = scoutStep.result as any;
  const items = ((rawScout?.result ?? rawScout) ?? []) as unknown as QueueItem[];

  const effectiveWriterOptions: WriterOptions = {
    cwd,
    ...options.writerOptions,
  };

  const effectiveVerifierOptions: VerifierOptions = {
    cwd,
    ...options.verifierOptions,
  };

  // Loop over queued items
  let segmentEndedByDeadline = false;
  let consecutiveModelFailures = 0;
  const processedKeysInSegment = new Set<string>();

  for (const item of items) {
    if (processedKeysInSegment.has(item.key)) {
      continue;
    }
    processedKeysInSegment.add(item.key);

    if (config.crewStopAfterMinutes) {
      const elapsedMinutes = (getTime() - startTime) / (1000 * 60);
      if (elapsedMinutes >= config.crewStopAfterMinutes) {
        segmentEndedByDeadline = true;
        break;
      }
    }
    const existingByKey = store.get(item.key);
    if (existingByKey && FINAL_STATES.has(existingByKey.state as StepState)) {
      continue;
    }

    const allStoreItems = Object.values(store.getAll());
    const existingByMutant = allStoreItems.find(
      (rec) =>
        rec.mutantId === item.mutantId &&
        FINAL_STATES.has(rec.state as StepState)
    );
    if (existingByMutant) {
      continue;
    }

    const currentCost = getTotalCostUsd(runLog);
    if (currentCost >= config.crewCostCapUsd) {
      const state: StepState = "skipped_cap";
      runLog.append({
        agent: "runner",
        event: "skipped",
        key: item.key,
        state,
        detail: { reason: "Cost cap reached", currentCost },
      });
      store.set(item.key, {
        key: item.key,
        mutantId: item.mutantId,
        file: item.file,
        testFile: item.testFile,
        line: item.line,
        state,
        updatedAt: new Date().toISOString(),
      });
      await journalStore.save({
        taskId: `night-${nightId}`,
        epochId: item.key,
        stepId: "skipped_cap",
        idempotencyKey: `${item.key}:skipped_cap`,
        stepKind: "compute",
        status: "succeeded",
        result: { state: "skipped_cap" },
      });
      continue;
    }

    const maxTries = config.crewMaxTries || 2;
    let rejectionReason: string | undefined;
    // A key counts toward model_unavailable only if a try hit a key or credit error and no try did anything else.
    let sawModelError = false;
    let sawOtherOutcome = false;

    for (let tryNum = 1; tryNum <= maxTries; tryNum++) {
      const checkRecord = store.get(item.key);
      const isFinishedForTry =
        checkRecord &&
        (checkRecord.tryFinished === tryNum ||
          checkRecord.lastCompletedTry === tryNum);

      let writerResult: any;

      if (!isFinishedForTry) {
        const writerEpoch = await runOmegaDurableTaskEpoch({
          taskId: `night-${nightId}`,
          epochId: `${item.key}-writer-${tryNum}`,
          journal: journalStore,
          takeOverStepIds: [`writer-try-${tryNum}`],
          steps: [
            {
              stepId: `writer-try-${tryNum}`,
              stepKind: "activity",
              handler: async () => {
                runLog.append({
                  agent: "writer",
                  event: "try_started",
                  key: item.key,
                  try: tryNum as 1 | 2,
                  state: "writing",
                });

                store.set(item.key, {
                  ...store.get(item.key),
                  key: item.key,
                  mutantId: item.mutantId,
                  file: item.file,
                  testFile: item.testFile,
                  line: item.line,
                  state: "writing",
                  try: tryNum,
                  updatedAt: new Date().toISOString(),
                });

                let res = await runWriter(
                  item,
                  tryNum as 1 | 2,
                  rejectionReason,
                  effectiveWriterOptions
                );

                if (res.status === "lost_connection") {
                  runLog.append({
                    agent: "writer",
                    event: "try_started",
                    key: item.key,
                    try: tryNum as 1 | 2,
                    state: "writing",
                    detail: { rerun: true, reason: "lost_connection" },
                  });
                  res = await runWriter(
                    item,
                    tryNum as 1 | 2,
                    rejectionReason,
                    effectiveWriterOptions
                  );
                }

                runLog.append({
                  agent: "writer",
                  event: "try_finished",
                  key: item.key,
                  try: tryNum as 1 | 2,
                  state: "writing",
                  costUsd: res.costUsd,
                  detail: {
                    status: res.status,
                    exitCode: res.exitCode,
                    sessionId: res.sessionId,
                  },
                });

                store.set(item.key, {
                  ...store.get(item.key),
                  key: item.key,
                  mutantId: item.mutantId,
                  file: item.file,
                  testFile: item.testFile,
                  line: item.line,
                  state: "writing",
                  try: tryNum,
                  lastCompletedTry: tryNum,
                  tryFinished: tryNum,
                  writerStatus: res.status,
                  writerError: res.error,
                  costUsd: res.costUsd,
                  updatedAt: new Date().toISOString(),
                });

                return { result: toJson(res) };
              },
            },
          ],
        });

        const writerStep = writerEpoch.steps.find(
          (s) => s.stepId === `writer-try-${tryNum}`
        );

        if (!writerStep || writerStep.status === "failed" || !writerStep.result) {
          writerResult = {
            status: "failed",
            error: writerStep?.error || "Writer step failed",
          };
        } else {
          const rawResult = writerStep.result as any;
          writerResult =
            rawResult && typeof rawResult === "object" && "status" in rawResult
              ? rawResult
              : rawResult?.result ?? rawResult;
        }

        if (writerResult.status === "config_error") {
          store.set(item.key, {
            ...store.get(item.key),
            key: item.key,
            mutantId: item.mutantId,
            file: item.file,
            testFile: item.testFile,
            line: item.line,
            state: "needs_you",
            updatedAt: new Date().toISOString(),
          });
          throw new Error(
            `Configuration error during Tirion call: ${writerResult.error}`
          );
        }
      } else {
        writerResult = {
          status: checkRecord.writerStatus || "proposed",
          error: checkRecord.writerError,
        };
      }

      if (writerResult.status === "proposed") {
        sawOtherOutcome = true;
        store.set(item.key, {
          ...store.get(item.key),
          key: item.key,
          mutantId: item.mutantId,
          file: item.file,
          testFile: item.testFile,
          line: item.line,
          state: "verifying",
          try: tryNum,
          updatedAt: new Date().toISOString(),
        });

        const verifierEpoch = await runOmegaDurableTaskEpoch({
          taskId: `night-${nightId}`,
          epochId: `${item.key}-verify-${tryNum}`,
          journal: journalStore,
          takeOverStepIds: [`verify-try-${tryNum}`],
          steps: [
            {
              stepId: `verify-try-${tryNum}`,
              stepKind: "activity",
              handler: async () => {
                const res = await verifyTest(
                  item,
                  tryNum as 1 | 2,
                  effectiveVerifierOptions
                );
                return { result: toJson(res) };
              },
            },
          ],
        });

        const verifyStep = verifierEpoch.steps.find(
          (s) => s.stepId === `verify-try-${tryNum}`
        );

        if (!verifyStep || verifyStep.status === "failed" || !verifyStep.result) {
          runLog.append({
            agent: "verifier",
            event: "blocked",
            key: item.key,
            try: tryNum as 1 | 2,
            state: "needs_you",
            detail: { error: verifyStep?.error || "Verifier step failed" },
          });
          store.set(item.key, {
            ...store.get(item.key),
            key: item.key,
            mutantId: item.mutantId,
            file: item.file,
            testFile: item.testFile,
            line: item.line,
            state: "needs_you",
            updatedAt: new Date().toISOString(),
          });
          break;
        }

        const rawVerdict = verifyStep.result as any;
        const verdict: Verdict =
          rawVerdict && typeof rawVerdict === "object" && rawVerdict.schemaVersion === 1
            ? rawVerdict
            : (rawVerdict?.result as Verdict);

        if (verdict.result === "accepted") {
          const testFilePath = path.resolve(cwd, item.testFile);
          const acceptedTestContent = fs.existsSync(testFilePath)
            ? fs.readFileSync(testFilePath, "utf-8")
            : "";
          runLog.append({
            agent: "verifier",
            event: "verdict",
            key: item.key,
            try: tryNum as 1 | 2,
            state: "accepted",
            detail: { verdict },
          });
          store.set(item.key, {
            ...store.get(item.key),
            key: item.key,
            mutantId: item.mutantId,
            file: item.file,
            testFile: item.testFile,
            acceptedTest: {
              path: item.testFile,
              content: acceptedTestContent,
            },
            line: item.line,
            state: "accepted",
            verdict,
            updatedAt: new Date().toISOString(),
          });
          break; // Key done and accepted!
        }

        if (verdict.result === "possible_bug") {
          runLog.append({
            agent: "verifier",
            event: "verdict",
            key: item.key,
            try: tryNum as 1 | 2,
            state: "possible_bug",
            detail: { verdict },
          });
          store.set(item.key, {
            ...store.get(item.key),
            key: item.key,
            mutantId: item.mutantId,
            file: item.file,
            testFile: item.testFile,
            line: item.line,
            state: "possible_bug",
            verdict,
            updatedAt: new Date().toISOString(),
          });
          break; // Key done as possible_bug!
        }

        // Verdict rejected
        rejectionReason = verdict.reason || "Verifier rejected proposed test";
        runLog.append({
          agent: "verifier",
          event: "verdict",
          key: item.key,
          try: tryNum as 1 | 2,
          state: "verifying",
          detail: { verdict },
        });

        if (tryNum === maxTries) {
          store.set(item.key, {
            ...store.get(item.key),
            key: item.key,
            mutantId: item.mutantId,
            file: item.file,
            testFile: item.testFile,
            line: item.line,
            state: "needs_you",
            verdict,
            updatedAt: new Date().toISOString(),
          });
          runLog.append({
            agent: "verifier",
            event: "blocked",
            key: item.key,
            state: "needs_you",
            detail: { reason: "max_tries_exceeded", lastVerdict: verdict },
          });
        }
      } else {
        // Writer failed to propose
        rejectionReason =
          writerResult.error || `Writer failed with status ${writerResult.status}`;
        const errText = String(writerResult.error || writerResult.finalText || "");
        const isModelErr =
          writerResult.status === "failed_try" &&
          /401|403|429|quota|api[\s_-]?key|billing|credit/i.test(errText);

        if (isModelErr) {
          sawModelError = true;
        } else {
          sawOtherOutcome = true;
        }

        if (tryNum === maxTries) {
          store.set(item.key, {
            ...store.get(item.key),
            key: item.key,
            mutantId: item.mutantId,
            file: item.file,
            testFile: item.testFile,
            line: item.line,
            state: "needs_you",
            updatedAt: new Date().toISOString(),
          });
          runLog.append({
            agent: "writer",
            event: "blocked",
            key: item.key,
            state: "needs_you",
            detail: { reason: "max_tries_exceeded", lastWriter: writerResult },
          });
        }
      }
    }

    if (sawModelError && !sawOtherOutcome) {
      consecutiveModelFailures++;
    } else {
      consecutiveModelFailures = 0;
    }

    if (consecutiveModelFailures >= 3) {
      const redactedErr = redactTokens(rejectionReason || "model_unavailable");
      runLog.append({
        agent: "runner",
        event: "blocked",
        detail: { reason: "model_unavailable", error: redactedErr },
      });

      const itemIdx = items.indexOf(item);
      const remainingItems = items.slice(itemIdx + 1);
      for (const remItem of remainingItems) {
        const existingRem = store.get(remItem.key);
        if (!existingRem || !FINAL_STATES.has(existingRem.state as StepState)) {
          runLog.append({
            agent: "runner",
            event: "skipped",
            key: remItem.key,
            state: "skipped_cap",
            detail: { reason: "model_unavailable" },
          });
          store.set(remItem.key, {
            key: remItem.key,
            mutantId: remItem.mutantId,
            file: remItem.file,
            testFile: remItem.testFile,
            line: remItem.line,
            state: "skipped_cap",
            updatedAt: new Date().toISOString(),
          });
          await journalStore.save({
            taskId: `night-${nightId}`,
            epochId: remItem.key,
            stepId: "skipped_cap",
            idempotencyKey: `${remItem.key}:skipped_cap`,
            stepKind: "compute",
            status: "succeeded",
            result: { state: "skipped_cap" },
          });
        }
      }
      break;
    }
  }

  // Omega durable step 2: Gatekeeper
  let prRecords: PrRecord[] = [];
  const previousSegmentEnds = runLog.readRecords().filter((r) => r.event === "segment_ended").length;
  const segmentIndex = previousSegmentEnds + 1;

  const gatekeeperEpoch = await runOmegaDurableTaskEpoch({
    taskId: `night-${nightId}`,
    epochId: `epoch-gatekeeper-${segmentIndex}`,
    journal: journalStore,
    takeOverStepIds: [`gatekeeper-${segmentIndex}`],
    steps: [
      {
        stepId: `gatekeeper-${segmentIndex}`,
        stepKind: "activity",
        handler: async () => {
          const hasGithubAuth = Boolean(
            options.gatekeeperOptions?.githubClient ||
              options.githubClient ||
              (config.githubToken && config.githubRepository)
          );

          if (!hasGithubAuth) {
            runLog.append({
              agent: "gatekeeper",
              event: "blocked",
              detail: {
                reason:
                  "Missing GITHUB_TOKEN or GITHUB_REPOSITORY environment variable",
              },
            });
            return { result: toJson({ prRecords: [], skipped: true }) };
          }

          const records = await runGatekeeper({
            cwd,
            nightId,
            store,
            runLog,
            config,
            ...options.gatekeeperOptions,
            ...(options.githubClient ? { githubClient: options.githubClient } : {}),
          });
          return { result: toJson({ prRecords: records }) };
        },
      },
    ],
  });

  const gatekeeperStep = gatekeeperEpoch.steps.find(
    (s) => s.stepId === `gatekeeper-${segmentIndex}`
  );
  if (gatekeeperStep?.result) {
    const rawGk = gatekeeperStep.result as any;
    const gkObj = (rawGk?.result ?? rawGk) as any;
    if (gkObj && Array.isArray(gkObj.prRecords)) {
      prRecords = gkObj.prRecords;
    }
  }

  if (segmentEndedByDeadline) {
    runLog.append({
      agent: "runner",
      event: "segment_ended",
      detail: { reason: "deadline" },
    });
  } else {
    runLog.append({
      agent: "runner",
      event: "night_ended",
      detail: { nightId },
    });
  }

  // Durable step: Proof set (run before reporter on the last segment)
  let proofSetResult: ProofSetResult | undefined = undefined;

  const bugsPath = options.proofSetOptions?.bugsFile || path.join(cwd, "proof-set", "bugs.json");
  const isLastSegment = !segmentEndedByDeadline;
  const proofSetEnabled =
    isLastSegment && fs.existsSync(bugsPath) && process.env.CREW_PROOF_SET !== "0";

  if (proofSetEnabled) {
    const proofSetEpoch = await runOmegaDurableTaskEpoch({
      taskId: `night-${nightId}`,
      epochId: `epoch-proof-set-${segmentIndex}`,
      journal: journalStore,
      takeOverStepIds: [`proof-set-${segmentIndex}`],
      steps: [
        {
          stepId: `proof-set-${segmentIndex}`,
          stepKind: "activity",
          handler: async () => {
            try {
              try {
                execFileSync(GIT_BIN, ["fetch", "origin", "main"], { cwd, stdio: "ignore" });
              } catch {
                // Ignore fetch failure (e.g. offline or no origin remote)
              }

              const runnerFn = options.runProofSetFn || runProofSet;
              const ref = options.proofSetRef || process.env.PROOF_SET_REF || "origin/main";
              const psResult = await runnerFn({
                repoRoot: cwd,
                bugsFile: bugsPath,
                ref,
                ...(options.proofSetOptions || {}),
              });
              return { result: toJson(psResult) };
            } catch (err: any) {
              const errMsg = String(err?.message || err);
              runLog.append({
                agent: "runner",
                event: "proof_set_failed",
                detail: { error: errMsg },
              });
              return { result: toJson({ error: errMsg }) };
            }
          },
        },
      ],
    });

    const psStep = proofSetEpoch.steps.find((s) => s.stepId === `proof-set-${segmentIndex}`);
    if (psStep?.result) {
      const rawPs = psStep.result as any;
      const psObj = (rawPs?.result ?? rawPs) as any;
      if (psObj && psObj.enabled === true) {
        proofSetResult = psObj as ProofSetResult;
      } else if (psObj && psObj.error) {
        proofSetResult = {
          enabled: false,
          error: psObj.error,
        } as any;
      }
    }
  }

  // Omega durable step 3: Reporter
  await runOmegaDurableTaskEpoch({
    taskId: `night-${nightId}`,
    epochId: `epoch-reporter-${segmentIndex}`,
    journal: journalStore,
    takeOverStepIds: [`reporter-${segmentIndex}`],
    steps: [
      {
        stepId: `reporter-${segmentIndex}`,
        stepKind: "activity",
        handler: async () => {
          const reportData = await runReporter({
            nightId,
            cwd,
            runLog,
            store,
            prRecords,
            ...(proofSetResult ? { proofSetResult } : {}),
            ...options.reporterOptions,
          });
          return { result: toJson(reportData) };
        },
      },
    ],
  });
}

// CLI entrypoint if run directly
if (process.argv[1] && process.argv[1].endsWith("night.js")) {
  runNight()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Night runner failed:", err);
      process.exit(1);
    });
}
