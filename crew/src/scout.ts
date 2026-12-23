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

/** The Stryker config in this folder, else in its parent (the crew runs from crew/). */
function findStrykerConfig(cwd: string): string | undefined {
  for (const candidate of [
    path.resolve(cwd, "stryker.config.json"),
    path.resolve(cwd, "..", "stryker.config.json"),
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

export function getMutatePatterns(cwd?: string): string[] | undefined {
  const configFile = findStrykerConfig(cwd || process.cwd());
  if (configFile) {
    try {
      const raw = fs.readFileSync(configFile, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.mutate) && parsed.mutate.length > 0) {
        return parsed.mutate.filter((p: unknown) => typeof p === "string");
      }
    } catch {
      // Ignore parse errors
    }
  }

  return undefined;
}

function globToRegExp(pattern: string): RegExp {
  let res = pattern;
  res = res.replace(/\*\*\//g, "__GLOBSTAR_SLASH__");
  res = res.replace(/\*\*/g, "__GLOBSTAR__");
  res = res.replace(/\*/g, "__STAR__");
  res = res.replace(/\?/g, "__QUESTION__");
  res = res.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  res = res.replace(/__GLOBSTAR_SLASH__/g, "(?:.*/)?");
  res = res.replace(/__GLOBSTAR__/g, ".*");
  res = res.replace(/__STAR__/g, "[^/]*");
  res = res.replace(/__QUESTION__/g, "[^/]");
  return new RegExp(`^${res}$`);
}

export function isMutateTarget(
  filePath: string,
  mutatePatterns?: string[]
): boolean {
  const normPath = filePath.replace(/\\/g, "/").replace(/^\.\//, "");

  if (
    normPath.startsWith("crew/") ||
    normPath.startsWith("tests/") ||
    normPath.startsWith("node_modules/") ||
    normPath === "crew" ||
    normPath === "tests" ||
    normPath === "node_modules"
  ) {
    return false;
  }

  if (mutatePatterns && mutatePatterns.length > 0) {
    const positive = mutatePatterns.filter((p) => !p.startsWith("!"));
    const negative = mutatePatterns
      .filter((p) => p.startsWith("!"))
      .map((p) => p.slice(1));

    const matchesPositive = positive.some((p) => globToRegExp(p).test(normPath));
    const matchesNegative = negative.some((p) => globToRegExp(p).test(normPath));

    return matchesPositive && !matchesNegative;
  }

  return (
    normPath.startsWith("src/") &&
    normPath.endsWith(".ts") &&
    normPath !== "src/index.ts" &&
    normPath !== "src/types.ts"
  );
}

/**
 * Reads uncovered source files from SonarQube Cloud web API.
 */
export async function getSonarUncoveredFiles(
  hostUrl: string,
  projectKey: string,
  token: string,
  fetchFn?: FetchFn,
  cwd?: string,
  maxFiles: number = 5,
  mutatePatterns?: string[]
): Promise<string[]> {
  const cleanHost = hostUrl.replace(/\/$/, "");
  const realFetch = fetchFn || (globalThis as any).fetch;
  if (!realFetch) {
    throw new Error("fetch function is not available");
  }

  const patterns = mutatePatterns || getMutatePatterns(cwd);
  const pageSize = 500;
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  const uncoveredList: Array<{ path: string; uncoveredLines: number }> = [];

  while ((page - 1) * pageSize < total) {
    const url = `${cleanHost}/api/measures/component_tree?component=${encodeURIComponent(
      projectKey
    )}&metricKeys=uncovered_lines,coverage&qualifiers=FIL&strategy=leaves&ps=${pageSize}&p=${page}`;

    const response = await realFetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`SonarQube API returned status ${response.status}`);
    }

    const data = (await response.json()) as any;
    if (data.paging && typeof data.paging.total === "number") {
      total = data.paging.total;
    } else {
      total = 0;
    }

    const components = data.components || [];
    if (components.length === 0) {
      break;
    }

    for (const comp of components) {
      const measures = comp.measures || [];
      const uncMeasure = measures.find(
        (m: any) => m.metric === "uncovered_lines"
      );
      const uncVal = uncMeasure ? Number.parseInt(uncMeasure.value, 10) : 0;
      if (uncVal > 0) {
        const filePath =
          comp.path || (comp.key.includes(":") ? comp.key.split(":")[1] : comp.key);
        if (isMutateTarget(filePath, patterns)) {
          uncoveredList.push({ path: filePath, uncoveredLines: uncVal });
        }
      }
    }

    if (data.paging && typeof data.paging.total === "number") {
      if (page * pageSize >= total) {
        break;
      }
    } else {
      break;
    }
    page++;
  }

  uncoveredList.sort((a, b) => {
    if (b.uncoveredLines !== a.uncoveredLines) {
      return b.uncoveredLines - a.uncoveredLines;
    }
    return a.path.localeCompare(b.path);
  });

  return uncoveredList.slice(0, maxFiles).map((x) => x.path);
}

interface SourcePoint {
  line?: number;
  column?: number;
}

/** Cut the original code of a mutant out of its source. Stryker counts lines and columns from 1. */
export function extractSource(
  source: string,
  location?: { start?: SourcePoint; end?: SourcePoint }
): string {
  const { start, end } = location ?? {};
  if (!start?.line || !start.column || !end?.line || !end.column) {
    return "";
  }
  const lines = source.split("\n").slice(start.line - 1, end.line);
  if (lines.length === 0) {
    return "";
  }
  lines[lines.length - 1] = lines[lines.length - 1].slice(0, end.column - 1);
  lines[0] = lines[0].slice(start.column - 1);
  return lines.join("\n");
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

  const mutatePatterns = getMutatePatterns(cwd);
  let fetchedFromSonar = false;

  if (!filesToScout && sonarToken && sonarProjectKey) {
    fetchedFromSonar = true;
    try {
      filesToScout = await getSonarUncoveredFiles(
        sonarHostUrl,
        sonarProjectKey,
        sonarToken,
        options.fetchFn,
        cwd,
        config.crewScoutMaxFiles,
        mutatePatterns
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
  } else if (!filesToScout) {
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

  if (filesToScout && filesToScout.length > 0) {
    filesToScout = filesToScout.filter((f) => isMutateTarget(f, mutatePatterns));
  }

  if (fetchedFromSonar && filesToScout && filesToScout.length === 0) {
    if (runLog) {
      runLog.append({
        agent: "scout",
        event: "blocked",
        detail: { reason: "sonar_no_gaps" },
      });
    }
    filesToScout = undefined;
  }

  // Run Stryker
  if (options.strykerRunner) {
    await options.strykerRunner(filesToScout || []);
  } else {
    const configFile = findStrykerConfig(cwd);

    const strykerArgs = ["stryker", "run"];
    if (configFile) {
      strykerArgs.push(configFile);
    }
    strykerArgs.push("--incremental");
    if (filesToScout && filesToScout.length > 0) {
      strykerArgs.push("--mutate", filesToScout.join(","));
    }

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

  const queuedKeys = new Set<string>();

  // An incremental report also holds old results for files this run did not mutate.
  // Those can list bugs whose tests are already on main, so keep only the files asked for.
  const wanted = filesToScout?.length
    ? new Set(filesToScout.map((f) => path.posix.normalize(f)))
    : undefined;
  const files = Object.entries(report.files || {}).filter(
    ([filePath]) => !wanted || wanted.has(path.posix.normalize(filePath))
  );
  for (const [filePath, fileReport] of files) {
    const mutants = fileReport.mutants || [];
    for (const m of mutants) {
      if (m.status !== "Survived" && m.status !== "NoCoverage") {
        continue;
      }

      const mutator = m.mutatorName || m.mutator || "Unknown";
      const line = m.location?.start?.line ?? 1;
      const colStart = m.location?.start?.column ?? 1;
      const colEnd = m.location?.end?.column ?? 1;
      const replacement = m.replacement || "";

      const mutantId = generateMutantId(
        filePath,
        mutator,
        line,
        colEnd,
        replacement
      );

      const fileStem = path.basename(filePath, path.extname(filePath));
      const testFile = `tests/crew/${fileStem}.${mutantId}.test.ts`;

      const fullSrcPath = path.resolve(cwd, filePath);
      const srcContent = fs.existsSync(fullSrcPath)
        ? fs.readFileSync(fullSrcPath, "utf-8")
        : "";
      const original = extractSource(srcContent, m.location);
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

      // Skip keys already in queue
      if (queuedKeys.has(key)) {
        continue;
      }

      // Skip keys already in store
      if (store) {
        const existingByKey = store.get(key);
        if (existingByKey) {
          continue;
        }

        const allStoreItems = Object.values(store.getAll());
        const existingByMutant = allStoreItems.find(
          (rec) => rec.mutantId === mutantId
        );
        if (existingByMutant) {
          continue;
        }
      }

      queuedKeys.add(key);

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
