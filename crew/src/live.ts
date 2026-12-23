import type { StepRecord } from "./runlog.js";
import type { QueueItem, WriterResult } from "./writer.js";
import type { Verdict } from "./verifier.js";

export function isLive(env: Record<string, string | undefined> = process.env): boolean {
  return env.CREW_LIVE === "1";
}

function formatTime(ts: string): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) {
    return "00:00:00";
  }
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function formatRecord(record: StepRecord): string | undefined {
  const text = getRecordText(record);
  if (!text) {
    return undefined;
  }
  const timeStr = formatTime(record.ts);
  const agentPadded = record.agent.toUpperCase().padEnd(10, " ");
  return `${timeStr} ${agentPadded} ${text}`;
}

function getRecordText(record: StepRecord): string | undefined {
  const detail = record.detail || {};
  switch (record.event) {
    case "night_started":
      return `Night ${record.nightId || detail.nightId} started`;
    case "queued":
      return `Missed bug found: ${detail.file} line ${detail.line}`;
    case "verdict":
      return formatVerdictText(record);
    case "resumed":
      return `OMEGA RESUMED from its journal. Finished bugs skipped: ${detail.skippedFinal}`;
    case "pr_updated":
      return `PR #${detail.prNumber} opened. Waiting for the SonarQube quality gate`;
    case "merged":
      return `PR #${detail.prNumber} merged after the SonarQube quality gate passed`;
    case "blocked":
      return `Blocked: ${detail.reason}`;
    case "night_ended":
      return "Night finished";
    default:
      return undefined;
  }
}

function formatVerdictText(record: StepRecord): string {
  if (record.state === "accepted") {
    return "ACCEPTED: the test catches the bug";
  }
  const verdict = record.detail?.verdict as Verdict | undefined;
  const reason =
    typeof verdict?.reason === "string" && verdict.reason.length > 0
      ? verdict.reason
      : record.state || "";
  return `Rejected: ${reason}`;
}

function cleanSnippet(snippet: string, maxLen: number): string {
  return snippet.replace(/\r?\n/g, " ").slice(0, maxLen);
}

/** Long code: start both snippets a little before the first difference, so the change is visible. */
function changeStart(original: string, replacement: string): number {
  let same = 0;
  while (same < original.length && original[same] === replacement[same]) {
    same++;
  }
  return same > 60 ? same - 30 : 0;
}

export function formatTirionStart(
  item: QueueItem,
  tryNumber: number,
  bin: string
): string[] {
  const from = changeStart(item.original, item.replacement);
  const orig = cleanSnippet(item.original.slice(from), 80);
  const repl = cleanSnippet(item.replacement.slice(from), 80);
  return [
    `TIRION starts (try ${tryNumber})`,
    `  Planted bug: ${item.file}:${item.line}  ${orig}  ->  ${repl}`,
    `  $ ${bin} -p "<write one test for this bug>" --format result-json`,
  ];
}

export function formatTirionResult(result: WriterResult): string[] {
  const lines: string[] = [];

  const parts: string[] = [`TIRION finished: ${result.status}`];
  if (typeof result.costUsd === "number") {
    parts.push(`cost $${result.costUsd.toFixed(2)}`);
  }
  if (result.sessionId) {
    parts.push(`session ${result.sessionId}`);
  }
  lines.push(parts.join(", "));

  if (result.finalText) {
    const cleanFinal = cleanSnippet(result.finalText, 200);
    lines.push(`  Tirion says: ${cleanFinal}`);
  }

  if (result.diff) {
    const diffLines = extractDiffLines(result.diff);
    lines.push(...diffLines);
  }

  return lines;
}

const MAX_TEST_LINES = 12;

/**
 * The Writer returns a git diff for a changed test file, but the whole file for a new one.
 * Show the added lines of a diff, or the code of a new file without imports and blank lines.
 */
function extractDiffLines(diff: string): string[] {
  const rawLines = diff.split(/\r?\n/);
  const isGitDiff = rawLines.some((line) => line.startsWith("+++ "));
  const shown = isGitDiff
    ? rawLines.filter((line) => line.startsWith("+") && !line.startsWith("+++"))
    : rawLines.filter((line) => line.trim() !== "" && !line.startsWith("import "));
  return shown.slice(0, MAX_TEST_LINES).map((line) => `    ${line}`);
}
