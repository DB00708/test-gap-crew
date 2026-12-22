import * as fs from "fs";
import * as path from "path";
import { SectionHeadline, SectionFileScores, SectionProofSet, SectionRunFacts } from "./reporter.js";

export interface MutationScoreDetail {
  score: number;
  killed: number;
  survived: number;
  total: number;
  label: string;
}

export interface MutationScoreData {
  before: MutationScoreDetail;
  after: MutationScoreDetail;
  perFile?: Array<{ file: string; total: number; killedBefore: number; killedAfter: number }>;
  perFileNote?: string;
}

export interface NightDashboardData {
  nightId: string;
  headline: SectionHeadline | null;
  runFacts: SectionRunFacts | null;
  fileScores: SectionFileScores | null;
  proofSet: SectionProofSet | null;
  verdictTimestamps: string[];
  resumedTimestamps: string[];
  segmentEndedTimestamps: string[];
  plugDetails?: {
    killTime: string;
    skippedFinal: number;
    verdictsBeforeKill: number;
  } | null;
}

export interface DashboardData {
  generatedAt: string;
  officialNightId: string;
  plugNightId: string;
  latestProofSetNightId: string | null;
  mutationScore: MutationScoreData | null;
  nights: Record<string, NightDashboardData>;
}

export function buildDashboardData(docsDir: string): DashboardData {
  const nightsDir = path.join(docsDir, "nights");
  const nightsData: Record<string, NightDashboardData> = {};

  if (fs.existsSync(nightsDir)) {
    const entries = fs.readdirSync(nightsDir, { withFileTypes: true });
    const nightFolders = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();

    for (const nightId of nightFolders) {
      const dirPath = path.join(nightsDir, nightId);
      const reportPath = path.join(dirPath, "report.json");
      const logPath = path.join(dirPath, "log.jsonl");

      let headline: SectionHeadline | null = null;
      let runFacts: SectionRunFacts | null = null;
      let fileScores: SectionFileScores | null = null;
      let proofSet: SectionProofSet | null = null;

      if (fs.existsSync(reportPath)) {
        try {
          const reportRaw = fs.readFileSync(reportPath, "utf-8");
          const report = JSON.parse(reportRaw);
          headline = report.headline ?? null;
          runFacts = report.runFacts ?? null;
          fileScores = report.fileScores ?? null;
          proofSet = report.proofSet ?? null;
        } catch {
          // Ignore parse error
        }
      }

      const verdictTimestamps: string[] = [];
      const resumedTimestamps: string[] = [];
      const segmentEndedTimestamps: string[] = [];
      let plugDetails: NightDashboardData["plugDetails"] = null;

      if (fs.existsSync(logPath)) {
        try {
          const logRaw = fs.readFileSync(logPath, "utf-8");
          const lines = logRaw.split("\n").filter((l) => l.trim().length > 0);
          const events: Array<{ ts: string; event: string; detail?: any }> = [];

          for (const line of lines) {
            try {
              const rec = JSON.parse(line);
              if (rec && typeof rec.ts === "string" && typeof rec.event === "string") {
                events.push(rec);
                if (rec.event === "verdict") {
                  verdictTimestamps.push(rec.ts);
                } else if (rec.event === "resumed") {
                  resumedTimestamps.push(rec.ts);
                } else if (rec.event === "segment_ended") {
                  segmentEndedTimestamps.push(rec.ts);
                }
              }
            } catch {
              // Ignore line parse error
            }
          }

          const resumedIdx = events.findIndex((e) => e.event === "resumed");
          if (resumedIdx >= 0) {
            const prevEvent = resumedIdx > 0 ? events[resumedIdx - 1] : events[resumedIdx];
            const resumedEvent = events[resumedIdx];
            const verdictsBefore = events
              .slice(0, resumedIdx)
              .filter((e) => e.event === "verdict").length;

            plugDetails = {
              killTime: prevEvent.ts,
              skippedFinal: resumedEvent.detail?.skippedFinal ?? 0,
              verdictsBeforeKill: verdictsBefore,
            };
          }
        } catch {
          // Ignore log read error
        }
      }

      nightsData[nightId] = {
        nightId,
        headline,
        runFacts,
        fileScores,
        proofSet,
        verdictTimestamps,
        resumedTimestamps,
        segmentEndedTimestamps,
        plugDetails,
      };
    }
  }

  // Mutation score
  let mutationScore: MutationScoreData | null = null;
  const mutationPath = path.join(docsDir, "dashboard", "mutation-score.json");
  if (fs.existsSync(mutationPath)) {
    try {
      const raw = fs.readFileSync(mutationPath, "utf-8");
      mutationScore = JSON.parse(raw);
    } catch {
      // Ignore
    }
  }

  // Determine key night IDs
  const nightIds = Object.keys(nightsData);
  const officialNightId =
    nightIds.find((id) => id === "2026-12-18-official") ||
    nightIds.find((id) => id.includes("official")) ||
    nightIds[0] ||
    "";

  const plugNightId =
    nightIds.find((id) => id === "2026-12-18-plug") ||
    nightIds.find((id) => id.includes("plug")) ||
    nightIds[0] ||
    "";

  const proofSetNightIds = nightIds.filter(
    (id) => nightsData[id].proofSet?.enabled === true
  );
  const latestProofSetNightId =
    proofSetNightIds.length > 0
      ? proofSetNightIds[proofSetNightIds.length - 1]
      : null;

  return {
    generatedAt: new Date().toISOString(),
    officialNightId,
    plugNightId,
    latestProofSetNightId,
    mutationScore,
    nights: nightsData,
  };
}
