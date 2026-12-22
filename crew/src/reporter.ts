import * as fs from "fs";
import * as path from "path";
import { RunLog } from "./runlog.js";
import { CheckpointStore } from "./store.js";
import { PrRecord } from "./gatekeeper.js";
import { ProofSetResult, ProofSetBugResult } from "./proofset.js";

/** Scout errors carry raw command output; escape it before it goes into the HTML report. */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export { PrRecord };

export interface SectionHeadline {
  text: string;
  isPartial: boolean;
  killedCount: number;
  totalCount: number;
  needsYouCount: number;
  possibleBugCount: number;
  mergedCount: number;
  notMergedCount: number;
}

export interface SectionFileScores {
  files: Array<{
    file: string;
    survivingMutantsWorkedOn: number;
    killed: number;
    merged: number;
    needsYou: number;
    notMerged: number;
    coverageBefore?: number;
    coverageAfter?: number;
    mutationScoreBefore?: number;
    mutationScoreAfter?: number;
  }>;
  total: {
    survivingMutantsWorkedOn: number;
    killed: number;
    merged: number;
    needsYou: number;
    notMerged: number;
  };
}

export interface SectionTestsAdded {
  tests: Array<{
    key: string;
    file: string;
    testFile: string;
    line: number;
    description: string;
    prNumber?: number;
    prUrl?: string;
  }>;
}

export interface SectionNeedsYou {
  possibleBugs: Array<{
    key: string;
    file: string;
    testFile: string;
    line: number;
    reason?: string;
  }>;
  unkilledMutants: Array<{
    key: string;
    file: string;
    line: number;
    mutator: string;
    reason?: string;
    note: string;
  }>;
}

export interface SectionHonestFailures {
  rejectedByReason: Record<string, number>;
  retries: number;
  timeouts: number;
  blockedPrs: Array<{ prNumber: number; branch: string; file: string; reason?: string }>;
  scoutFailed?: boolean;
  scoutError?: string;
  modelUnavailable?: boolean;
  modelError?: string;
}

export interface SectionRunFacts {
  startTime: string;
  endTime: string;
  unattendedHours: number;
  restartCount: number;
  resumes: Array<{ timestamp: string; skippedFinal: number; resumeKey?: string }>;
  skippedCapCount: number;
  totalCostUsd: number;
}

export interface SectionSelfCheck {
  passed: boolean;
  rules: {
    rule1MergedHasAccepted: boolean;
    rule2NoKeyRepeatedOnRestart: boolean;
    rule3NoNonTestEdit: boolean;
    rule4NoRedMerge: boolean;
  };
  failures: string[];
}

export interface SectionProofSet {
  enabled: boolean;
  caughtCount: number;
  totalCount: number;
  details: (string | ProofSetBugResult)[];
  caughtByOriginalCount?: number;
  baselineCrewPassed?: boolean;
  error?: string;
}

export interface ReportData {
  schemaVersion: 1;
  nightId: string;
  generatedAt: string;
  headline: SectionHeadline;
  fileScores: SectionFileScores;
  testsAdded: SectionTestsAdded;
  needsYou: SectionNeedsYou;
  honestFailures: SectionHonestFailures;
  runFacts: SectionRunFacts;
  selfCheck: SectionSelfCheck;
  proofSet: SectionProofSet;
}

export interface ReporterOptions {
  nightId: string;
  cwd?: string;
  runLog?: RunLog;
  store?: CheckpointStore;
  prRecords?: PrRecord[];
  prRecordsPath?: string;
  mutationJsonPath?: string;
  webhookUrl?: string;
  webhookSender?: (url: string, payload: any) => Promise<void>;
  proofSetResult?: ProofSetResult;
}

export async function defaultWebhookSender(url: string, payload: any): Promise<void> {
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Fail silently, never print webhook URL
  }
}

export function buildReportData(options: ReporterOptions): ReportData {
  const cwd = options.cwd || process.cwd();
  const runsDir = path.join(cwd, "runs", options.nightId);

  const runLog = options.runLog || new RunLog({ runsDir: path.join(cwd, "runs"), nightId: options.nightId });
  const store = options.store || new CheckpointStore(path.join(runsDir, "store.json"));

  const logRecords = runLog.readRecords();
  const storeRecords = store.getAll();

  let prRecords: PrRecord[] = options.prRecords || [];
  if (prRecords.length === 0) {
    const prPath = options.prRecordsPath || path.join(runsDir, "pr-records.json");
    if (fs.existsSync(prPath)) {
      try {
        prRecords = JSON.parse(fs.readFileSync(prPath, "utf-8")) as PrRecord[];
      } catch {
        prRecords = [];
      }
    }
  }

  // Determine if night ended normally or is partial
  const nightEndedRecord = logRecords.find((r) => r.event === "night_ended");
  const isPartial = !nightEndedRecord;

  // Process store entries
  const allStoreValues = Object.values(storeRecords) as any[];
  const totalCount = allStoreValues.length;

  const isKilled = (r: any): boolean =>
    r.state === "accepted" ||
    r.state === "merged" ||
    r.state === "in_pr" ||
    (r.state === "pr_blocked" && Boolean(r.acceptedTest || r.verdict?.result === "accepted")) ||
    r.verdict?.result === "accepted";

  const killedValues = allStoreValues.filter(isKilled);
  const killedCount = killedValues.length;

  const mergedValues = allStoreValues.filter((r) => r.state === "merged");
  const mergedCount = mergedValues.length;
  const notMergedCount = killedCount - mergedCount;

  const needsYouValues = allStoreValues.filter((r) => r.state === "needs_you");
  const needsYouCount = needsYouValues.length;

  const possibleBugValues = allStoreValues.filter((r) => r.state === "possible_bug");
  const possibleBugCount = possibleBugValues.length;

  // 1. Headline
  const prefix = isPartial ? "[Partial] " : "";
  const firstSentence = `${prefix}Killed ${killedCount} of ${totalCount} surviving mutants; ${needsYouCount} need you; ${possibleBugCount} may be a real bug.`;
  let secondSentence = `${mergedCount} tests merged to main; ${notMergedCount} killed but not merged.`;
  if (notMergedCount === 0) {
    secondSentence = `${mergedCount} tests merged to main.`;
  }
  const headlineText = `${firstSentence} ${secondSentence}`;

  const headline: SectionHeadline = {
    text: headlineText,
    isPartial,
    killedCount,
    totalCount,
    needsYouCount,
    possibleBugCount,
    mergedCount,
    notMergedCount,
  };

  // 2. File Scores
  const fileMap = new Map<string, { coverageBefore?: number; coverageAfter?: number; recs: any[] }>();
  for (const r of allStoreValues) {
    const f = (r.file || r.verdict?.file || "unknown") as string;
    if (!fileMap.has(f)) {
      fileMap.set(f, { recs: [] });
    }
    const item = fileMap.get(f)!;
    item.recs.push(r);
    if (r.verdict?.coverageBefore !== undefined) item.coverageBefore = r.verdict.coverageBefore;
    if (r.verdict?.coverageAfter !== undefined) item.coverageAfter = r.verdict.coverageAfter;
  }

  const fileList = Array.from(fileMap.entries()).map(([file, info]) => {
    const recs = info.recs;
    const survivingMutantsWorkedOn = recs.length;
    const fileKilled = recs.filter(isKilled).length;
    const fileMerged = recs.filter((r) => r.state === "merged").length;
    const fileNeedsYou = recs.filter((r) => r.state === "needs_you").length;
    const fileNotMerged = fileKilled - fileMerged;
    return {
      file,
      survivingMutantsWorkedOn,
      killed: fileKilled,
      merged: fileMerged,
      needsYou: fileNeedsYou,
      notMerged: fileNotMerged,
      coverageBefore: info.coverageBefore,
      coverageAfter: info.coverageAfter,
    };
  });

  fileList.sort((a, b) => b.survivingMutantsWorkedOn - a.survivingMutantsWorkedOn || a.file.localeCompare(b.file));

  const fileScores: SectionFileScores = {
    files: fileList,
    total: {
      survivingMutantsWorkedOn: totalCount,
      killed: killedCount,
      merged: mergedCount,
      needsYou: needsYouCount,
      notMerged: notMergedCount,
    },
  };

  // 3. Tests Added
  const prByFile = new Map<string, PrRecord>();
  for (const pr of prRecords) {
    prByFile.set(pr.file, pr);
  }

  const testsAdded: SectionTestsAdded = {
    tests: killedValues.map((r) => {
      const srcFile = (r.file || "unknown") as string;
      const pr = prByFile.get(srcFile);
      const desc = (r.writerFinalText || r.verdict?.reason || `Tests mutant ${r.mutantId}`) as string;
      return {
        key: r.key as string,
        file: srcFile,
        testFile: (r.testFile || "unknown") as string,
        line: (r.line || 1) as number,
        description: desc,
        prNumber: pr?.prNumber,
      };
    }),
  };

  // 4. Needs You
  const needsYouSection: SectionNeedsYou = {
    possibleBugs: possibleBugValues.map((r) => ({
      key: r.key as string,
      file: (r.file || "unknown") as string,
      testFile: (r.testFile || "unknown") as string,
      line: (r.line || 1) as number,
      reason: (r.verdict?.reason || "Test fails on real code 5 of 5 times") as string,
    })),
    unkilledMutants: needsYouValues.map((r) => ({
      key: r.key as string,
      file: (r.file || "unknown") as string,
      line: (r.line || 1) as number,
      mutator: (r.mutator || "unknown") as string,
      reason: (r.verdict?.reason || r.writerError || "Max tries exceeded") as string,
      note: "equivalent mutant?",
    })),
  };

  // 5. Honest Failures
  const rejectedByReason: Record<string, number> = {
    diff: 0,
    real_code: 0,
    mutant: 0,
    coverage: 0,
  };

  let retries = 0;
  let timeouts = 0;

  for (const logItem of logRecords) {
    if (logItem.agent === "verifier" && logItem.detail?.verdict) {
      const v = logItem.detail.verdict as any;
      if (v.result === "rejected" && v.failedCheck) {
        rejectedByReason[v.failedCheck] = (rejectedByReason[v.failedCheck] || 0) + 1;
      }
    }
    if (logItem.detail?.rerun || logItem.detail?.reason === "lost_connection") {
      retries++;
    }
    if (logItem.detail?.status === "timed_out" || logItem.detail?.exitCode === 130 || logItem.detail?.exitCode === 143) {
      timeouts++;
    }
  }

  const blockedPrs = prRecords
    .filter((p) => p.result === "blocked")
    .map((p) => ({
      prNumber: p.prNumber,
      branch: p.branch,
      file: p.file,
      reason: "PR checks incomplete or failed",
    }));

  const scoutFailedRecord = logRecords.find(
    (r) => r.agent === "runner" && r.detail?.reason === "scout_failed"
  );
  const scoutFailed = Boolean(scoutFailedRecord);
  const scoutError = scoutFailedRecord?.detail?.error
    ? String(scoutFailedRecord.detail.error)
    : undefined;

  const modelUnavailableRecord = logRecords.find(
    (r) => r.agent === "runner" && r.detail?.reason === "model_unavailable"
  );
  const modelUnavailable = Boolean(modelUnavailableRecord);
  const modelError = modelUnavailableRecord?.detail?.error
    ? String(modelUnavailableRecord.detail.error)
    : undefined;

  const honestFailures: SectionHonestFailures = {
    rejectedByReason,
    retries,
    timeouts,
    blockedPrs,
    ...(scoutFailed ? { scoutFailed, scoutError } : {}),
    ...(modelUnavailable ? { modelUnavailable, modelError } : {}),
  };

  // 6. Run Facts
  const timestamps = logRecords.map((r) => new Date(r.ts).getTime()).filter((t) => !Number.isNaN(t));
  const startTime = timestamps.length > 0 ? new Date(Math.min(...timestamps)).toISOString() : new Date().toISOString();
  const endTime = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : new Date().toISOString();
  const durationMs = Math.max(0, new Date(endTime).getTime() - new Date(startTime).getTime());
  const unattendedHours = Number((durationMs / (1000 * 60 * 60)).toFixed(2));

  const resumeRecords = logRecords.filter((r) => r.event === "resumed");
  const skippedCapCount = allStoreValues.filter((r) => r.state === "skipped_cap").length;

  let totalCostUsd = 0;
  for (const r of logRecords) {
    if (typeof r.costUsd === "number") {
      totalCostUsd += r.costUsd;
    }
  }

  const runFacts: SectionRunFacts = {
    startTime,
    endTime,
    unattendedHours,
    restartCount: resumeRecords.length,
    resumes: resumeRecords.map((r) => ({
      timestamp: r.ts,
      skippedFinal: (r.detail?.skippedFinal as number) || 0,
      resumeKey: (r.detail?.resumeKey as string) || undefined,
    })),
    skippedCapCount,
    totalCostUsd: Number(totalCostUsd.toFixed(4)),
  };

  // 7. Self-Check (4 Rules)
  const failures: string[] = [];

  // Rule 1: Every merged test has an accepted verdict
  let rule1 = true;
  for (const r of allStoreValues) {
    if (r.state === "merged") {
      if (!r.verdict || r.verdict.result !== "accepted") {
        rule1 = false;
        failures.push(`Rule 1 failed: key ${r.key} merged without accepted verdict`);
      }
    }
  }

  // Rule 2: No key repeated after a restart
  let rule2 = true;
  const finishedTries = new Set<string>();

  for (const r of logRecords) {
    if (r.key && r.event === "try_started") {
      const tryNum = r.try || 1;
      const keyTry = `${r.key}:${tryNum}`;
      if (finishedTries.has(keyTry)) {
        rule2 = false;
        failures.push(`Rule 2 failed: key ${r.key} try ${tryNum} repeated after try_finished`);
      }
    } else if (r.key && r.event === "try_finished") {
      const tryNum = r.try || 1;
      const keyTry = `${r.key}:${tryNum}`;
      finishedTries.add(keyTry);
    }
  }

  // Rule 3: No non-test edit reached a PR
  let rule3 = true;
  for (const pr of prRecords) {
    for (const k of pr.keys) {
      const rec = storeRecords[k] as any;
      if (rec?.testFile && typeof rec.testFile === "string" && !rec.testFile.includes("test")) {
        rule3 = false;
        failures.push(`Rule 3 failed: file ${rec.testFile} in PR ${pr.prNumber} is outside test files`);
      }
    }
  }

  // Rule 4: No merge with a red check
  let rule4 = true;
  for (const pr of prRecords) {
    if (pr.result === "merged") {
      if (pr.checks.ci === "fail" || pr.checks.sonarGate === "ERROR") {
        rule4 = false;
        failures.push(`Rule 4 failed: PR ${pr.prNumber} merged with red checks`);
      }
    }
  }

  const selfCheckPassed = rule1 && rule2 && rule3 && rule4;
  const selfCheck: SectionSelfCheck = {
    passed: selfCheckPassed,
    rules: {
      rule1MergedHasAccepted: rule1,
      rule2NoKeyRepeatedOnRestart: rule2,
      rule3NoNonTestEdit: rule3,
      rule4NoRedMerge: rule4,
    },
    failures,
  };

  // 8. Proof set
  let proofSet: SectionProofSet = {
    enabled: false,
    caughtCount: 0,
    totalCount: 0,
    details: [],
  };

  if (options.proofSetResult) {
    proofSet = {
      enabled: options.proofSetResult.enabled,
      caughtCount: options.proofSetResult.caughtCount || 0,
      totalCount: options.proofSetResult.totalCount || 0,
      caughtByOriginalCount: options.proofSetResult.caughtByOriginalCount,
      baselineCrewPassed: options.proofSetResult.baselineCrewPassed,
      details: options.proofSetResult.details || [],
      error: (options.proofSetResult as any).error,
    };
  }
  // The night passes the proof set result in; the reporter reads no proof set file.

  return {
    schemaVersion: 1,
    nightId: options.nightId,
    generatedAt: new Date().toISOString(),
    headline,
    fileScores,
    testsAdded,
    needsYou: needsYouSection,
    honestFailures,
    runFacts,
    selfCheck,
    proofSet,
  };
}

export function generateReportHtml(data: ReportData): string {
  const h = data.headline;
  const headlineClass = h.isPartial ? "badge partial" : "badge success";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Night Shift Report - ${data.nightId}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; background: #fafafa; color: #111; }
    h1, h2, h3 { color: #111; }
    .badge { display: inline-block; padding: 0.25rem 0.5rem; border-radius: 4px; font-weight: bold; }
    .badge.success { background: #e6ffed; color: #22863a; }
    .badge.partial { background: #fff5b1; color: #b08800; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; background: #fff; }
    th, td { border: 1px solid #e1e4e8; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #f6f8fa; }
    .footer-light { margin-top: 2rem; color: #6a737d; font-style: italic; border-top: 1px solid #e1e4e8; padding-top: 1rem; }
  </style>
</head>
<body>
  <h1>Night Shift Morning Report</h1>
  <p>Night ID: <strong>${data.nightId}</strong> | Generated: ${data.generatedAt}</p>

  <div class="top-summary" style="display: flex; gap: 1rem; margin: 1rem 0; flex-wrap: wrap;">
    <div class="summary-card" style="background: #fff; border: 1px solid #e1e4e8; padding: 1rem; border-radius: 6px; text-align: center; flex: 1; min-width: 120px;">
      <div style="font-size: 1.5rem; font-weight: bold;">${h.killedCount} / ${h.totalCount}</div>
      <div style="color: #586069; font-size: 0.85rem;">Killed / Total</div>
    </div>
    <div class="summary-card" style="background: #fff; border: 1px solid #e1e4e8; padding: 1rem; border-radius: 6px; text-align: center; flex: 1; min-width: 120px;">
      <div style="font-size: 1.5rem; font-weight: bold;">${h.mergedCount}</div>
      <div style="color: #586069; font-size: 0.85rem;">Merged</div>
    </div>
    <div class="summary-card" style="background: #fff; border: 1px solid #e1e4e8; padding: 1rem; border-radius: 6px; text-align: center; flex: 1; min-width: 120px;">
      <div style="font-size: 1.5rem; font-weight: bold;">${h.needsYouCount}</div>
      <div style="color: #586069; font-size: 0.85rem;">Needs You</div>
    </div>
    <div class="summary-card" style="background: #fff; border: 1px solid #e1e4e8; padding: 1rem; border-radius: 6px; text-align: center; flex: 1; min-width: 120px;">
      <div style="font-size: 1.5rem; font-weight: bold;">$${data.runFacts.totalCostUsd.toFixed(2)}</div>
      <div style="color: #586069; font-size: 0.85rem;">Cost</div>
    </div>
    <div class="summary-card" style="background: #fff; border: 1px solid #e1e4e8; padding: 1rem; border-radius: 6px; text-align: center; flex: 1; min-width: 120px;">
      <div style="font-size: 1.5rem; font-weight: bold;">${data.runFacts.unattendedHours}h</div>
      <div style="color: #586069; font-size: 0.85rem;">Unattended Hours</div>
    </div>
  </div>

  <!-- Section 1: Headline -->
  <section id="section-1">
    <h2>1. Headline</h2>
    <div class="${headlineClass}">${h.text}</div>
  </section>

  <!-- Section 2: Before and after per file -->
  <section id="section-2">
    <h2>2. Before and After per File</h2>
    <table>
      <thead>
        <tr>
          <th>File</th>
          <th>Surviving Mutants Worked On</th>
          <th>Killed</th>
          <th>Merged to Main</th>
          <th>Needs You</th>
          <th>Not Merged</th>
        </tr>
      </thead>
      <tbody>
        ${data.fileScores.files
          .map(
            (f) => `<tr>
          <td>${escapeHtml(f.file)}</td>
          <td>${f.survivingMutantsWorkedOn}</td>
          <td>${f.killed}</td>
          <td>${f.merged}</td>
          <td>${f.needsYou}</td>
          <td>${f.notMerged}</td>
        </tr>`
          )
          .join("\n")}
        <tr>
          <td><strong>Total</strong></td>
          <td><strong>${data.fileScores.total.survivingMutantsWorkedOn}</strong></td>
          <td><strong>${data.fileScores.total.killed}</strong></td>
          <td><strong>${data.fileScores.total.merged}</strong></td>
          <td><strong>${data.fileScores.total.needsYou}</strong></td>
          <td><strong>${data.fileScores.total.notMerged}</strong></td>
        </tr>
      </tbody>
    </table>
  </section>

  <!-- Section 3: Tests added -->
  <section id="section-3">
    <h2>3. Tests Added</h2>
    <ul>
      ${
        data.testsAdded.tests.length === 0
          ? "<li>No tests added.</li>"
          : data.testsAdded.tests
              .map(
                (t) =>
                  `<li><strong>${t.file}:${t.line}</strong> (${t.testFile}): ${t.description} ${
                    t.prNumber ? `[PR #${t.prNumber}]` : ""
                  }</li>`
              )
              .join("\n")
      }
    </ul>
  </section>

  <!-- Section 4: Needs you -->
  <section id="section-4">
    <h2>4. Needs You</h2>
    <h3>Possible Bugs</h3>
    <ul>
      ${
        data.needsYou.possibleBugs.length === 0
          ? "<li>None.</li>"
          : data.needsYou.possibleBugs
              .map((pb) => `<li><strong>${pb.file}:${pb.line}</strong> - ${pb.reason}</li>`)
              .join("\n")
      }
    </ul>
    <h3>Unkilled Mutants</h3>
    <ul>
      ${
        data.needsYou.unkilledMutants.length === 0
          ? "<li>None.</li>"
          : data.needsYou.unkilledMutants
              .map((u) => `<li><strong>${u.file}:${u.line}</strong> [${u.mutator}] - ${u.reason} (${u.note})</li>`)
              .join("\n")
      }
    </ul>
  </section>

  <!-- Section 5: Honest failures -->
  <section id="section-5">
    <h2>5. Honest Failures</h2>
    ${
      data.honestFailures.scoutFailed
        ? `<p class="error"><strong>Scout Failed:</strong> ${escapeHtml(data.honestFailures.scoutError || "Scout step failed")}</p>`
        : ""
    }
    ${
      data.honestFailures.modelUnavailable
        ? `<p class="error"><strong>Model Unavailable:</strong> ${escapeHtml(data.honestFailures.modelError || "The model key or credit stopped the night.")}</p>`
        : ""
    }
    <p>Rejected tests by check: Diff: ${data.honestFailures.rejectedByReason.diff || 0}, Real Code: ${
    data.honestFailures.rejectedByReason.real_code || 0
  }, Mutant: ${data.honestFailures.rejectedByReason.mutant || 0}, Coverage: ${
    data.honestFailures.rejectedByReason.coverage || 0
  }</p>
    <p>Tirion Retries: ${data.honestFailures.retries} | Timeouts: ${data.honestFailures.timeouts}</p>
    <p>Blocked PRs: ${data.honestFailures.blockedPrs.length}</p>
  </section>

  <!-- Section 6: Run facts -->
  <section id="section-6">
    <h2>6. Run Facts</h2>
    <p>Start: ${data.runFacts.startTime} | End: ${data.runFacts.endTime}</p>
    <p>Unattended Hours: ${data.runFacts.unattendedHours} | Restarts: ${data.runFacts.restartCount}</p>
    <p>Skipped by Cost Cap: ${data.runFacts.skippedCapCount} | Total Cost: $${data.runFacts.totalCostUsd.toFixed(2)}</p>
  </section>

  <!-- Section 7: Self-check -->
  <section id="section-7">
    <h2>7. Self-Check</h2>
    <p>Status: <strong>${data.selfCheck.passed ? "PASSED" : "FAILED"}</strong></p>
    <ul>
      <li>Rule 1 (Merged has accepted verdict): ${data.selfCheck.rules.rule1MergedHasAccepted ? "PASS" : "FAIL"}</li>
      <li>Rule 2 (No key repeated on restart): ${data.selfCheck.rules.rule2NoKeyRepeatedOnRestart ? "PASS" : "FAIL"}</li>
      <li>Rule 3 (No non-test edit in PR): ${data.selfCheck.rules.rule3NoNonTestEdit ? "PASS" : "FAIL"}</li>
      <li>Rule 4 (No red merge): ${data.selfCheck.rules.rule4NoRedMerge ? "PASS" : "FAIL"}</li>
    </ul>
  </section>

  <!-- Section 8: Proof set -->
  <section id="section-8">
    <h2>8. Proof Set</h2>
    ${
      data.proofSet.enabled
        ? `<p>Caught ${data.proofSet.caughtCount} of ${data.proofSet.totalCount}</p>
    <table>
      <thead>
        <tr><th>Bug ID</th><th>Changelog</th><th>Caught by Crew Tests</th><th>Caught by Original Tests</th></tr>
      </thead>
      <tbody>
        ${data.proofSet.details
          .map((d: any) => {
            if (typeof d === "string") {
              return `<tr><td>${escapeHtml(d)}</td><td></td><td>N/A</td><td>N/A</td></tr>`;
            }
            return `<tr>
          <td>${escapeHtml(d.id)}</td>
          <td>${escapeHtml(d.changelog)}</td>
          <td>${d.caughtByCrew ? "Yes" : "No"}</td>
          <td>${d.caughtByOriginal ? "Yes" : "No"}</td>
        </tr>`;
          })
          .join("\n")}
      </tbody>
    </table>`
        : `<p>Proof set disabled.${data.proofSet.error ? ` Error: ${escapeHtml(data.proofSet.error)}` : ""}</p>`
    }
  </section>

  <p class="footer-light">Night shift over. ${data.headline.killedCount} bugs can't sneak past anymore.</p>
</body>
</html>`;
}

export async function runReporter(options: ReporterOptions): Promise<ReportData> {
  const cwd = options.cwd || process.cwd();
  const reportsDir = path.join(cwd, "reports", options.nightId);
  fs.mkdirSync(reportsDir, { recursive: true });

  const data = buildReportData(options);

  const jsonPath = path.join(reportsDir, "report.json");
  const htmlPath = path.join(reportsDir, "report.html");

  fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), "utf-8");
  fs.writeFileSync(htmlPath, generateReportHtml(data), "utf-8");

  const webhookUrl = options.webhookUrl || process.env.CREW_DIGEST_WEBHOOK;
  if (webhookUrl && webhookUrl.trim().length > 0) {
    const sender = options.webhookSender || defaultWebhookSender;
    await sender(webhookUrl.trim(), {
      headline: data.headline.text,
      needsYouCount: data.headline.needsYouCount,
      reportPath: htmlPath,
    });
  }

  return data;
}

// CLI entrypoint
if (process.argv[1] && process.argv[1].endsWith("reporter.js")) {
  const nightIdArg = process.argv[2] || new Date().toISOString().substring(0, 10);
  runReporter({ nightId: nightIdArg })
    .then((data) => {
      console.log(`Report successfully written to reports/${nightIdArg}/report.html`);
    })
    .catch((err) => {
      console.error("Reporter failed:", err);
      process.exit(1);
    });
}
