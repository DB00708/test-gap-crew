import { CheckpointStore } from "./store.js";
import { RunLog, StepState } from "./runlog.js";
import { CrewConfig, loadCrewConfig } from "./config.js";
import { generateMutantId, generateStoreKey, hash12 } from "./ids.js";
import { QueueItem } from "./writer.js";
import * as fs from "fs";
import * as path from "path";
import { execFileSync } from "child_process";

export type FetchFn = (url: string, init?: any) => Promise<any>;

export interface ScoutOptions {
  store?: CheckpointStore;
  runLog?: RunLog;
  config?: CrewConfig;
  cwd?: string;
  files?: string[];
  strykerRunner?: (files: string[]) => Promise<void>;
  mutationReportPath?: string;
  fetchFn?: FetchFn;
}

export interface StrykerMutantLocation {
  start: { line: number; column: number };
  end: { line: number; column: number };
}

export interface StrykerMutant {
  id: string;
  mutatorName?: string;
  mutator?: string;
  replacement: string;
  location: StrykerMutantLocation;
  status: "Survived" | "NoCoverage" | string;
}

export interface StrykerFileReport {
  language?: string;
  source?: string;
  mutants?: StrykerMutant[];
}

export interface StrykerMutationReport {
  schemaVersion?: string;
  files?: Record<string, StrykerFileReport>;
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
 * Reads uncovered source files from SonarQube Cloud web API.
 */
export async function getSonarUncoveredFiles(
  hostUrl: string,
  projectKey: string,
  token: string,
  fetchFn?: FetchFn
): Promise<string[]> {
  const cleanHost = hostUrl.replace(/\/$/, "");
  const url = `${cleanHost}/api/measures/component_tree?component=${encodeURIComponent(
    projectKey
  )}&metricKeys=uncovered_lines,coverage&qualifiers=FIL&strategy=leaves`;

  const realFetch = fetchFn || (globalThis as any).fetch;
  if (!realFetch) {
    throw new Error("fetch function is not available");
  }

  const response = await realFetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`SonarQube API returned status ${response.status}`);
  }

  const data = (await response.json()) as any;
  const components = data.components || [];
  const uncoveredFiles: string[] = [];

  for (const comp of components) {
    const measures = comp.measures || [];
    const uncMeasure = measures.find(
      (m: any) => m.metric === "uncovered_lines"
    );
    if (uncMeasure && Number.parseInt(uncMeasure.value, 10) > 0) {
      const filePath =
        comp.path || (comp.key.includes(":") ? comp.key.split(":")[1] : comp.key);
      uncoveredFiles.push(filePath);
    }
  }

  return uncoveredFiles;
}

/**
 * Runs Scout to build queue items from SonarQube uncovered lines and Stryker mutants.
 */
export async function runScout(options: ScoutOptions = {}): Promise<QueueItem[]> {
  const cwd = options.cwd || process.cwd();
  const config = options.config || loadCrewConfig();
  const store = options.store;
  const runLog = options.runLog;

  const sonarToken = process.env.SONAR_TOKEN;
  const sonarProjectKey = process.env.SONAR_PROJECT_KEY;
  const sonarHostUrl = process.env.SONAR_HOST_URL || "https://sonarcloud.io";

  let filesToScout: string[] | undefined = options.files;
  if (!filesToScout && process.env.CREW_SCOUT_FILES?.trim()) {
    filesToScout = process.env.CREW_SCOUT_FILES.trim()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (!filesToScout && sonarToken && sonarProjectKey) {
    try {
      filesToScout = await getSonarUncoveredFiles(
        sonarHostUrl,
        sonarProjectKey,
        sonarToken,
        options.fetchFn
      );
    } catch (err) {
      if (runLog) {
        runLog.append({
          agent: "scout",
          event: "blocked",
          detail: { reason: "sonar_unavailable", error: String(err) },
        });
      }
    }
  } else {
    if (runLog) {
      runLog.append({
        agent: "scout",
        event: "blocked",
        detail: {
          reason: "sonar_unavailable",
          note: "SONAR_TOKEN or SONAR_PROJECT_KEY not set",
        },
      });
    }
  }

  // Run Stryker
  if (options.strykerRunner) {
    await options.strykerRunner(filesToScout || []);
  } else {
    let configFile: string | undefined;
    const rootConfigFile = path.resolve(cwd, "stryker.config.json");
    const parentConfigFile = path.resolve(cwd, "..", "stryker.config.json");
    if (fs.existsSync(rootConfigFile)) {
      configFile = rootConfigFile;
    } else if (fs.existsSync(parentConfigFile)) {
      configFile = parentConfigFile;
    }

    const mutateArg =
      filesToScout && filesToScout.length > 0
        ? filesToScout.join(",")
        : "src/**/*.ts";

    const strykerArgs = ["stryker", "run"];
    if (configFile) {
      strykerArgs.push(configFile);
    }
    strykerArgs.push("--incremental", "--mutate", mutateArg);

    execFileSync("npx", strykerArgs, {
      cwd,
      stdio: "inherit",
    });
  }

  // Read mutation.json
  const reportPath =
    options.mutationReportPath ||
    path.join(cwd, "reports/mutation/mutation.json");
  if (!fs.existsSync(reportPath)) {
    throw new Error(`Mutation report not found at ${reportPath}`);
  }

  const reportRaw = fs.readFileSync(reportPath, "utf-8");
  const report = JSON.parse(reportRaw) as StrykerMutationReport;

  const queuedAt = new Date().toISOString();
  const items: QueueItem[] = [];

  const files = report.files || {};
  for (const [filePath, fileReport] of Object.entries(files)) {
    const mutants = fileReport.mutants || [];
    for (const m of mutants) {
      if (m.status !== "Survived" && m.status !== "NoCoverage") {
        continue;
      }

      const fileStem = path.basename(filePath, path.extname(filePath));
      const testFile = `tests/crew/${fileStem}.test.ts`;

      const mutator = m.mutatorName || m.mutator || "Unknown";
      const line = m.location?.start?.line ?? 1;
      const colStart = m.location?.start?.column ?? 1;
      const colEnd = m.location?.end?.column ?? 1;
      const original = "";
      const replacement = m.replacement || "";

      const mutantId = generateMutantId(
        filePath,
        mutator,
        line,
        colEnd,
        replacement
      );

      const fullSrcPath = path.resolve(cwd, filePath);
      const srcContent = fs.existsSync(fullSrcPath)
        ? fs.readFileSync(fullSrcPath, "utf-8")
        : "";
      const srcSha256 = hash12(srcContent);

      const fullTestPath = path.resolve(cwd, testFile);
      const testContent = fs.existsSync(fullTestPath)
        ? fs.readFileSync(fullTestPath, "utf-8")
        : "";
      const testSha256 = fs.existsSync(fullTestPath)
        ? hash12(testContent)
        : "none";

      const key = generateStoreKey(
        mutantId,
        srcContent,
        fs.existsSync(fullTestPath) ? testContent : "none"
      );

      // Skip keys already in final state in store
      if (store) {
        const existingByKey = store.get(key);
        if (existingByKey && FINAL_STATES.has(existingByKey.state as StepState)) {
          continue;
        }

        const allStoreItems = Object.values(store.getAll());
        const existingByMutant = allStoreItems.find(
          (rec) =>
            rec.mutantId === mutantId &&
            FINAL_STATES.has(rec.state as StepState)
        );
        if (existingByMutant) {
          continue;
        }
      }

      items.push({
        schemaVersion: 1,
        key,
        mutantId,
        strykerId: String(m.id),
        file: filePath,
        line,
        columnStart: colStart,
        columnEnd: colEnd,
        mutator,
        original,
        replacement,
        status: m.status as "Survived" | "NoCoverage",
        testFile,
        srcSha256,
        testSha256,
        queuedAt,
      });
    }
  }

  // Sort by file, then line
  items.sort((a, b) => {
    if (a.file !== b.file) {
      return a.file.localeCompare(b.file);
    }
    return a.line - b.line;
  });

  // Cap at CREW_MAX_QUEUE (default 80)
  const maxQueue = config.crewMaxQueue || 80;
  const cappedItems = items.slice(0, maxQueue);

  if (runLog) {
    for (const item of cappedItems) {
      runLog.append({
        agent: "scout",
        event: "queued",
        key: item.key,
        state: "queued",
        detail: { mutantId: item.mutantId, file: item.file, line: item.line },
      });
    }
  }

  return cappedItems;
}
