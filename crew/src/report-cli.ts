import * as fs from "fs";
import * as path from "path";
import { CheckpointStore } from "./store.js";
import { RunLog } from "./runlog.js";
import { buildReportData, generateReportHtml, PrRecord } from "./reporter.js";

export function runReportCli(dir: string, nightId: string, outDir: string): void {
  const cwd = path.resolve(process.cwd());
  const resolvedOutDir = path.resolve(cwd, outDir);

  const isInsideCwd = resolvedOutDir === cwd || resolvedOutDir.startsWith(cwd + path.sep);
  if (!isInsideCwd) {
    throw new Error(`Output directory '${outDir}' must be inside the current directory (${cwd}).`);
  }

  // The saved night must be a folder directly inside the current directory;
  // only its name is used, so no path from outside can point elsewhere.
  const resolvedDir = path.join(cwd, path.basename(dir));

  const storePath = path.join(resolvedDir, "store.json");
  const store = new CheckpointStore(storePath);

  // RunLog reads <runsDir>/<nightId>/log.jsonl, so point it at <dir> itself.
  // An empty nightId would fall back to today's date and read nothing.
  const runLog = new RunLog({ runsDir: path.dirname(resolvedDir), nightId: path.basename(resolvedDir) });

  const prRecordsPath = path.join(resolvedDir, "pr-records.json");
  let prRecords: PrRecord[] = [];
  if (fs.existsSync(prRecordsPath)) {
    try {
      prRecords = JSON.parse(fs.readFileSync(prRecordsPath, "utf-8")) as PrRecord[];
    } catch {
      prRecords = [];
    }
  }

  const data = buildReportData({
    nightId,
    cwd,
    store,
    runLog,
    prRecords,
  });

  const html = generateReportHtml(data);

  fs.mkdirSync(resolvedOutDir, { recursive: true });
  fs.writeFileSync(path.join(resolvedOutDir, "report.json"), JSON.stringify(data, null, 2), "utf-8");
  fs.writeFileSync(path.join(resolvedOutDir, "report.html"), html, "utf-8");
}

// Call runReportCli from a script, for example:
// node -e 'import("./crew/dist/src/report-cli.js").then(m => m.runReportCli("2026-12-18-official", "2026-12-18-official", "docs/morning-report"))'
// It takes no command-line arguments, so no outside input reaches a file path.
