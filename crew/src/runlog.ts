import * as fs from "fs";
import * as path from "path";
import { isLive, formatRecord } from "./live.js";

export type AgentName =
  | "scout"
  | "writer"
  | "verifier"
  | "gatekeeper"
  | "reporter"
  | "runner";

export type EventType =
  | "queued"
  | "try_started"
  | "try_finished"
  | "verdict"
  | "pr_updated"
  | "merged"
  | "blocked"
  | "skipped"
  | "resumed"
  | "night_started"
  | "night_ended"
  | "segment_ended"
  | "proof_set_failed";

export type StepState =
  | "queued"
  | "writing"
  | "verifying"
  | "accepted"
  | "in_pr"
  | "merged"
  | "needs_you"
  | "possible_bug"
  | "pr_blocked"
  | "skipped_cap";

export interface StepRecord {
  schemaVersion: 1;
  ts: string;
  nightId: string;
  seq: number;
  key?: string;
  agent: AgentName;
  event: EventType;
  try?: 1 | 2;
  state?: StepState;
  detail?: Record<string, unknown>;
  costUsd?: number;
}

export interface RunLogOptions {
  runsDir?: string;
  nightId?: string;
}

export class RunLog {
  private runsDir: string;
  private nightId: string;
  private logFilePath: string;
  private currentSeq: number;

  constructor(options: RunLogOptions = {}) {
    this.runsDir = path.resolve(options.runsDir || "runs");
    this.nightId =
      options.nightId || new Date().toISOString().substring(0, 10);
    this.logFilePath = path.join(this.runsDir, this.nightId, "log.jsonl");
    this.currentSeq = 0;
    this.initSeq();
  }

  private initSeq(): void {
    if (fs.existsSync(this.logFilePath)) {
      try {
        const lines = fs
          .readFileSync(this.logFilePath, "utf-8")
          .split("\n")
          .filter((line: string) => line.trim().length > 0);
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line) as StepRecord;
            if (typeof parsed.seq === "number" && parsed.seq > this.currentSeq) {
              this.currentSeq = parsed.seq;
            }
          } catch {
            // Ignore corrupted lines when initializing sequence counter
          }
        }
      } catch {
        // Ignore read errors
      }
    }
  }

  public append(
    entry: Omit<StepRecord, "schemaVersion" | "ts" | "nightId" | "seq"> & {
      ts?: string;
      nightId?: string;
      seq?: number;
    }
  ): StepRecord {
    const dir = path.dirname(this.logFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const seq = entry.seq ?? ++this.currentSeq;
    if (seq > this.currentSeq) {
      this.currentSeq = seq;
    }

    const record: StepRecord = {
      schemaVersion: 1,
      ts: entry.ts || new Date().toISOString(),
      nightId: entry.nightId || this.nightId,
      seq,
      ...entry,
    };

    fs.appendFileSync(this.logFilePath, `${JSON.stringify(record)}\n`, "utf-8");

    try {
      if (isLive()) {
        const text = formatRecord(record);
        if (text) {
          console.log(text);
        }
      }
    } catch {
      // Ignore print errors
    }

    return record;
  }

  public readRecords(): StepRecord[] {
    if (!fs.existsSync(this.logFilePath)) {
      return [];
    }
    const lines = fs
      .readFileSync(this.logFilePath, "utf-8")
      .split("\n")
      .filter((line: string) => line.trim().length > 0);

    const records: StepRecord[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isLast = i === lines.length - 1;
      try {
        records.push(JSON.parse(line) as StepRecord);
      } catch (err) {
        if (isLast) {
          const validLines = lines.slice(0, i);
          fs.writeFileSync(
            this.logFilePath,
            validLines.length > 0 ? validLines.join("\n") + "\n" : "",
            "utf-8"
          );
          const droppedRecord = this.append({
            agent: "runner",
            event: "blocked",
            detail: { reason: "log_line_dropped" },
          });
          records.push(droppedRecord);
        } else {
          throw new Error(`Corrupted log line at line ${i + 1}`);
        }
      }
    }

    return records;
  }

  public getLogFilePath(): string {
    return this.logFilePath;
  }
}
