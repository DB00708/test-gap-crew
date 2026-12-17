import {
  FileOmegaDurableTaskJournalStore,
  InMemoryOmegaDurableTaskJournalStore,
  OmegaDurableTaskJournalStore,
} from "@future-agi/omega-core";
import { CrewConfig, loadCrewConfig } from "./config.js";
import { RunLog, StepState } from "./runlog.js";
import { CheckpointRecord, CheckpointStore } from "./store.js";
import { QueueItem, runWriter, WriterOptions, WriterResult } from "./writer.js";

export interface CrewWorkerOptions {
  store: CheckpointStore;
  runLog: RunLog;
  journalStore?: OmegaDurableTaskJournalStore;
  config?: CrewConfig;
  writerOptions?: WriterOptions;
}

const FINAL_STATES = new Set<StepState>([
  "merged",
  "needs_you",
  "possible_bug",
  "pr_blocked",
  "skipped_cap",
]);

export class CrewWorker {
  private store: CheckpointStore;
  private runLog: RunLog;
  private journalStore: OmegaDurableTaskJournalStore;
  private config: CrewConfig;
  private writerOptions: WriterOptions;

  constructor(options: CrewWorkerOptions) {
    this.store = options.store;
    this.runLog = options.runLog;
    this.journalStore =
      options.journalStore ?? new InMemoryOmegaDurableTaskJournalStore();
    this.config = options.config ?? loadCrewConfig();
    this.writerOptions = options.writerOptions ?? {};
  }

  /**
   * Calculates total USD spent so far from run log step records.
   */
  public getTotalCostUsd(): number {
    const records = this.runLog.readRecords();
    let total = 0;
    for (const record of records) {
      if (typeof record.costUsd === "number") {
        total += record.costUsd;
      }
    }
    return total;
  }

  /**
   * Processes a list of queue items using Omega durable worker steps.
   */
  public async processQueue(items: QueueItem[]): Promise<void> {
    for (const item of items) {
      await this.processItem(item);
    }
  }

  public async processItem(item: QueueItem): Promise<void> {
    const existing = this.store.get(item.key);
    if (existing && FINAL_STATES.has(existing.state as StepState)) {
      return;
    }

    const currentCost = this.getTotalCostUsd();
    if (currentCost >= this.config.crewCostCapUsd) {
      const state: StepState = "skipped_cap";
      this.runLog.append({
        agent: "runner",
        event: "skipped",
        key: item.key,
        state,
        detail: { reason: "Cost cap reached", currentCost },
      });
      this.store.set(item.key, {
        key: item.key,
        mutantId: item.mutantId,
        state,
        updatedAt: new Date().toISOString(),
      });
      await this.journalStore.save({
        taskId: "crew-night",
        epochId: new Date().toISOString().substring(0, 10),
        stepId: "skipped_cap",
        idempotencyKey: `${item.key}:skipped_cap`,
        stepKind: "compute",
        status: "succeeded",
        result: { state: "skipped_cap" },
      });
      return;
    }

    const maxTries = this.config.crewMaxTries;
    let rejectionReason: string | undefined;

    for (let tryNum = 1; tryNum <= maxTries; tryNum++) {
      const checkRecord = this.store.get(item.key);
      const isFinishedForTry =
        checkRecord &&
        (checkRecord.tryFinished === tryNum ||
          checkRecord.lastCompletedTry === tryNum);

      if (isFinishedForTry) {
        if (checkRecord.writerStatus === "proposed") {
          break;
        }
        rejectionReason = checkRecord.writerError as string | undefined;
        continue;
      }

      this.runLog.append({
        agent: "writer",
        event: "try_started",
        key: item.key,
        try: tryNum as 1 | 2,
        state: "writing",
      });

      this.store.set(item.key, {
        key: item.key,
        mutantId: item.mutantId,
        state: "writing",
        try: tryNum,
        updatedAt: new Date().toISOString(),
      });

      await this.journalStore.save({
        taskId: "crew-night",
        epochId: new Date().toISOString().substring(0, 10),
        stepId: `try_${tryNum}_started`,
        idempotencyKey: `${item.key}:try_${tryNum}:started`,
        stepKind: "activity",
        status: "succeeded",
      });

      let result = await runWriter(
        item,
        tryNum as 1 | 2,
        rejectionReason,
        this.writerOptions
      );

      if (result.status === "lost_connection") {
        this.runLog.append({
          agent: "writer",
          event: "try_started",
          key: item.key,
          try: tryNum as 1 | 2,
          state: "writing",
          detail: { rerun: true, reason: "lost_connection" },
        });
        result = await runWriter(
          item,
          tryNum as 1 | 2,
          rejectionReason,
          this.writerOptions
        );
      }

      this.runLog.append({
        agent: "writer",
        event: "try_finished",
        key: item.key,
        try: tryNum as 1 | 2,
        state: "writing",
        costUsd: result.costUsd,
        detail: {
          status: result.status,
          exitCode: result.exitCode,
          sessionId: result.sessionId,
        },
      });

      this.store.set(item.key, {
        key: item.key,
        mutantId: item.mutantId,
        state: "writing",
        try: tryNum,
        lastCompletedTry: tryNum,
        tryFinished: tryNum,
        writerStatus: result.status,
        writerError: result.error,
        costUsd: result.costUsd,
        updatedAt: new Date().toISOString(),
      });

      const journalResultPayload: Record<string, unknown> = {
        status: result.status,
        exitCode: result.exitCode,
      };
      if (typeof result.costUsd === "number") {
        journalResultPayload.costUsd = result.costUsd;
      }

      await this.journalStore.save({
        taskId: "crew-night",
        epochId: new Date().toISOString().substring(0, 10),
        stepId: `try_${tryNum}_finished`,
        idempotencyKey: `${item.key}:try_${tryNum}:finished`,
        stepKind: "activity",
        status: "succeeded",
        result: journalResultPayload as unknown as any,
      });

      if (result.status === "proposed") {
        break;
      }

      if (result.status === "config_error") {
        const state: StepState = "needs_you";
        this.runLog.append({
          agent: "writer",
          event: "blocked",
          key: item.key,
          state,
          detail: { reason: "config_error", error: result.error },
        });
        this.store.set(item.key, {
          key: item.key,
          mutantId: item.mutantId,
          state,
          updatedAt: new Date().toISOString(),
        });
        throw new Error(
          `Configuration error during Tirion call: ${result.error}`
        );
      }

      if (tryNum < maxTries) {
        rejectionReason =
          result.error || `Attempt ${tryNum} rejected: ${result.status}`;
      } else {
        const state: StepState = "needs_you";
        this.runLog.append({
          agent: "writer",
          event: "blocked",
          key: item.key,
          state,
          detail: {
            reason: "max_tries_exceeded",
            lastStatus: result.status,
          },
        });
        this.store.set(item.key, {
          key: item.key,
          mutantId: item.mutantId,
          state,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }
}
