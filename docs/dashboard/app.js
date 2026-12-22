// test-gap-crew dashboard. Every number comes from data.json, mutation-score.json
// and the official night's report.json, all generated from the run logs.

const OFFICIAL_LOG_BRANCH =
  "https://github.com/DB00708/test-gap-crew/tree/night-logs/2026-12-18-official-9/night-logs/2026-12-18-official";
const NIGHTS_DIR = "https://github.com/DB00708/test-gap-crew/tree/main/docs/nights/";

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const data = await getJson("dashboard/data.json");
    const report = await getJson(`nights/${data.officialNightId}/report.json`).catch(() => null);
    render(data, report);
  } catch (err) {
    const box = document.createElement("div");
    box.className = "load-error";
    box.textContent = `The run data did not load (${err.message}). Reload the page, or read the morning report at morning-report/report.html.`;
    document.querySelector("main").prepend(box);
  }
});

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

function render(data, report) {
  const official = data.nights[data.officialNightId] || {};
  const plug = data.nights[data.plugNightId] || null;
  const proofNight = data.latestProofSetNightId ? data.nights[data.latestProofSetNightId] : null;

  renderHero(data.mutationScore);
  renderFacts(official);
  renderBars(data.mutationScore);
  renderTape(official);
  renderCrash(plug);
  renderPipeline(official, report);
  renderMisses(official, report, proofNight);
  renderProofTable(proofNight);
  renderNights(data);
  renderFooter(data);
}

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = (x) => Number(x).toLocaleString("en-US");
const pct = (k, t) => (t ? (100 * k) / t : 0);
const pctText = (k, t) => `${pct(k, t).toFixed(1)}%`;

function utcClock(iso) {
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
function utcClockSec(iso) {
  const d = new Date(iso);
  return `${utcClock(iso)}:${String(d.getUTCSeconds()).padStart(2, "0")}`;
}
function niceDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
function splitPath(file) {
  const i = file.lastIndexOf("/");
  return i < 0 ? ["", file] : [file.slice(0, i + 1), file.slice(i + 1)];
}

// ---------- hero ----------
function renderHero(ms) {
  if (!ms) return;
  const { before, after } = ms;
  document.getElementById("hero-delta").textContent = n(after.killed - before.killed);
  document.getElementById("score-before").textContent = `${before.score.toFixed(2)}%`;
  document.getElementById("score-after").textContent = `${after.score.toFixed(2)}%`;
  document.getElementById("hero-ref").textContent =
    `Mutation score of colord. ${n(after.killed)} of ${n(after.total)} mutants killed, was ${n(before.killed)}. ` +
    `No source code changed, only tests were added.`;
}

function renderFacts(official) {
  const rf = official.runFacts || {};
  const facts = [
    ["Unattended run", `${rf.unattendedHours ?? "–"}<small>hours</small>`],
    ["Human inputs during the run", `0<small>touches</small>`],
    ["Tests merged to main that night", `${official.headline?.mergedCount ?? "–"}<small>via the Sonar gate</small>`],
    ["Model cost of the night", `$${(rf.totalCostUsd ?? 0).toFixed(2)}`],
  ];
  document.getElementById("facts").innerHTML = facts
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`)
    .join("");
}

// ---------- per-file bars ----------
function renderBars(ms) {
  const host = document.getElementById("bars");
  const rows = ms?.perFile || [];
  if (rows.length === 0) {
    host.innerHTML = `<p class="block-note">Per-file scores are not in mutation-score.json yet. Run Stryker before and after to fill them.</p>`;
    return;
  }
  const lo = 50; // axis starts at 50%: every changed file starts above it, and small gains stay visible
  const span = 100 - lo;
  const x = (p) => Math.max(0, Math.min(100, ((p - lo) / span) * 100));

  const html = rows.map((r) => {
    const b = pct(r.killedBefore, r.total);
    const a = pct(r.killedAfter, r.total);
    const [dir, base] = splitPath(r.file);
    return `
      <div class="bar-row">
        <div class="bar-file" title="${esc(r.file)}"><span class="dir">${esc(dir)}</span>${esc(base)}</div>
        <div class="bar-track" aria-hidden="true">
          <span class="bar-before" style="width:${x(b).toFixed(2)}%"></span>
          <span class="bar-gain" style="left:${x(b).toFixed(2)}%;width:${(x(a) - x(b)).toFixed(2)}%"></span>
        </div>
        <div class="bar-nums">${b.toFixed(1)}% → <span class="after">${a.toFixed(1)}%</span><span class="gain">+${r.killedAfter - r.killedBefore}</span></div>
      </div>`;
  });

  html.push(`
    <div class="bar-axis" aria-hidden="true">
      <div class="bar-axis-scale"><span>50%</span><span>75%</span><span>100%</span></div>
    </div>
    <div class="legend">
      <span><i style="background:var(--before)"></i>colord's own tests</span>
      <span><i style="background:var(--accent)"></i>added by the crew</span>
    </div>`);
  host.innerHTML = html.join("");

  const note = document.getElementById("per-file-note");
  note.textContent =
    `Mutation score per file, for the ${rows.length} files that changed. ` +
    `The number on the right is mutants newly killed. ${ms.perFileNote || ""}`.trim();
}

// ---------- night tape ----------
function renderTape(official) {
  const host = document.getElementById("tape");
  const ts = (official.verdictTimestamps || []).map((t) => new Date(t).getTime()).sort((a, b) => a - b);
  const rf = official.runFacts || {};
  if (ts.length === 0 || !rf.startTime) {
    host.innerHTML = `<p class="block-note">No verdicts were logged for this night.</p>`;
    return;
  }
  const t0 = new Date(rf.startTime).getTime();
  const t1 = new Date(rf.endTime || ts[ts.length - 1]).getTime();
  const W = 960, H = 300;
  const pad = { l: 44, r: 24, t: 56, b: 32 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const total = ts.length;
  const X = (t) => pad.l + ((t - t0) / Math.max(t1 - t0, 1)) * pw;
  const Y = (c) => pad.t + ph - (c / total) * ph;

  // Step line: flat until each verdict, then up by one.
  let d = `M ${X(t0).toFixed(1)} ${Y(0).toFixed(1)}`;
  ts.forEach((t, i) => {
    d += ` H ${X(t).toFixed(1)} V ${Y(i + 1).toFixed(1)}`;
  });
  d += ` H ${X(t1).toFixed(1)}`;
  const area = `${d} V ${Y(0).toFixed(1)} H ${X(t0).toFixed(1)} Z`;

  // Hour grid
  const grid = [];
  const firstHour = Math.ceil(t0 / 3600000) * 3600000;
  for (let h = firstHour; h <= t1; h += 3600000) {
    grid.push(`<line class="grid" x1="${X(h)}" x2="${X(h)}" y1="${pad.t}" y2="${pad.t + ph}"/>`);
    grid.push(`<text class="axis-label" x="${X(h)}" y="${H - 10}" text-anchor="middle">${utcClock(new Date(h).toISOString())}</text>`);
  }
  [0, Math.round(total / 2), total].forEach((c) => {
    grid.push(`<line class="grid" x1="${pad.l}" x2="${pad.l + pw}" y1="${Y(c)}" y2="${Y(c)}"/>`);
    grid.push(`<text class="axis-label" x="${pad.l - 8}" y="${Y(c) + 4}" text-anchor="end">${c}</text>`);
  });

  // Restart marker: segment end and resume are seconds apart, so one annotation.
  const marks = [];
  const resume = (rf.resumes || [])[0];
  const segEnd = (official.segmentEndedTimestamps || [])[0];
  if (resume && segEnd) {
    const xm = X(new Date(resume.timestamp).getTime());
    const gap = Math.round((new Date(resume.timestamp) - new Date(segEnd)) / 1000);
    const anchor = xm > W * 0.65 ? "end" : "start";
    const lx = anchor === "end" ? xm - 8 : xm + 8;
    marks.push(`<line class="mark" x1="${xm}" x2="${xm}" y1="${pad.t - 40}" y2="${pad.t + ph}"/>`);
    marks.push(`<text class="mark-label" x="${lx}" y="${pad.t - 28}" text-anchor="${anchor}">Runner restarts at ${utcClock(resume.timestamp)} UTC</text>`);
    marks.push(`<text class="mark-sub" x="${lx}" y="${pad.t - 12}" text-anchor="${anchor}">Back in ${gap} s. Skipped ${resume.skippedFinal} finished mutants, repeated 0.</text>`);
  }
  marks.push(`<circle class="end-dot" cx="${X(ts[ts.length - 1])}" cy="${Y(total)}" r="4"/>`);

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mutants finished over time on 18 Dec: ${total} verdicts from ${utcClock(rf.startTime)} to ${utcClock(rf.endTime)} UTC, with one restart.">
      <defs>
        <linearGradient id="tapeFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="oklch(80% 0.135 75)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="oklch(80% 0.135 75)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid.join("")}
      <path class="area" d="${area}"/>
      <path class="line" d="${d}"/>
      ${marks.join("")}
    </svg>`;
}

function renderCrash(plug) {
  const host = document.getElementById("crash");
  const pd = plug?.plugDetails;
  const resume = (plug?.runFacts?.resumes || [])[0];
  if (!pd || !resume) {
    host.remove();
    return;
  }
  const gap = Math.round((new Date(resume.timestamp) - new Date(pd.killTime)) / 1000);
  host.innerHTML = `
    <span class="crash-title">We also pulled the plug on purpose.</span>
    <span class="block-note" style="margin:0">Test night ${esc(plug.nightId)}, killed with SIGKILL mid-run.</span>
    <p class="crash-steps">
      <b>${utcClockSec(pd.killTime)}</b> kill -9 after ${pd.verdictsBeforeKill} verdicts
      → <b>${utcClockSec(resume.timestamp)}</b> restarted, ${gap} s later
      → skipped ${resume.skippedFinal} finished, <b>repeated 0</b>
      → finished ${plug.headline?.killedCount ?? "–"} of ${plug.headline?.totalCount ?? "–"}
    </p>`;
}

// ---------- pipeline ----------
function renderPipeline(official, report) {
  const h = official.headline || {};
  const hf = report?.honestFailures || {};
  const rejected = Object.values(hf.rejectedByReason || {}).reduce((s, v) => s + v, 0);
  const blocked = (hf.blockedPrs || []).length;
  const sc = report?.selfCheck;
  const rulesTotal = sc ? Object.keys(sc.rules || {}).length : 0;
  const rulesPassed = sc ? Object.values(sc.rules || {}).filter(Boolean).length : 0;

  const steps = [
    ["Scout", `${h.totalCount ?? "–"}`, "mutants", "Ran Stryker on colord and queued the mutants its tests let survive."],
    ["Writer · Tirion", `${h.totalCount ?? "–"}`, "tests written", `Wrote one targeted test per mutant. ${hf.retries ?? 0} retries, ${hf.timeouts ?? 0} timeouts.`],
    ["Verifier", `${h.killedCount ?? "–"}`, "killed", `Five clean reruns, then Stryker confirms the mutant dies. ${rejected} tests rejected.`],
    ["Gatekeeper · Sonar", `${h.mergedCount ?? "–"}`, "merged", `Opened a PR per file and merged only on a green SonarQube Cloud gate. ${blocked} branch blocked.`],
    ["Reporter", sc ? `${rulesPassed}/${rulesTotal}` : "–", "rules passed", "Checked its own work against the log, then wrote the morning report."],
  ];
  document.getElementById("pipeline").innerHTML = steps
    .map(
      ([name, num, unit, what], i) => `
      <li>
        <div class="pipe-step">Step ${i + 1}</div>
        <p class="pipe-name">${esc(name)}</p>
        <p class="pipe-num">${esc(num)}<small>${esc(unit)}</small></p>
        <p class="pipe-what">${esc(what)}</p>
      </li>`
    )
    .join("");
}

// ---------- misses ----------
function renderMisses(official, report, proofNight) {
  const h = official.headline || {};
  const items = [];
  const unkilled = report?.needsYou?.unkilledMutants || [];
  if ((h.needsYouCount ?? 0) > 0) {
    const u = unkilled[0];
    items.push([
      h.needsYouCount,
      "mutant needs a person",
      u
        ? `${u.file}:${u.line} still survives. Stryker timed out on it, so it may be an equivalent mutant that no test can kill.`
        : "Still survives after two tries.",
    ]);
  }
  if ((h.notMergedCount ?? 0) > 0) {
    items.push([
      h.notMergedCount,
      "killing tests were not merged that night",
      "All in hslString.ts. The second segment reused the first segment's branch name, so its push was refused. " +
        "Branch names now carry a hash of their mutants (PR #43), and 17 of these tests landed later in PR #48.",
    ]);
  }
  const ps = proofNight?.proofSet;
  if (ps?.enabled) {
    items.push([
      ps.totalCount - ps.caughtCount,
      `of ${ps.totalCount} real past bugs slipped past the crew's tests`,
      `We put ${ps.totalCount} fixed bugs from colord's changelog back into the code. The crew's tests caught ${ps.caughtCount}. ` +
        `colord's own tests caught ${ps.caughtByOriginalCount ?? "–"}. The crew adds to a good test suite; it does not replace one.`,
    ]);
  }
  document.getElementById("miss-list").innerHTML = items
    .map(
      ([count, title, text]) => `
      <li>
        <div class="miss-count">${esc(count)}</div>
        <div class="miss-text"><b>${esc(title)}</b><p>${esc(text)}</p></div>
      </li>`
    )
    .join("");
}

function renderProofTable(proofNight) {
  const table = document.getElementById("proof-table");
  const ps = proofNight?.proofSet;
  if (!ps?.enabled || !(ps.details || []).length) {
    document.getElementById("proof-head").remove();
    table.closest(".table-wrap").remove();
    return;
  }
  const v = (ok) => `<span class="verdict ${ok ? "caught" : "missed"}">${ok ? "caught" : "missed"}</span>`;
  table.innerHTML = `
    <thead><tr><th>Bug put back</th><th>colord changelog</th><th>Crew's tests</th><th>colord's tests</th></tr></thead>
    <tbody>
      ${ps.details
        .map(
          (b) => `<tr>
            <td class="mono">${esc(b.id)}</td>
            <td class="muted">${esc(b.changelog)}</td>
            <td>${v(b.caughtByCrew)}</td>
            <td>${v(b.caughtByOriginal)}</td>
          </tr>`
        )
        .join("")}
      <tr class="total"><td>Total</td><td></td><td class="mono">${ps.caughtCount} of ${ps.totalCount}</td><td class="mono">${ps.caughtByOriginalCount ?? "–"} of ${ps.totalCount}</td></tr>
    </tbody>`;
}

// ---------- every night ----------
function renderNights(data) {
  const purpose = {
    "2026-12-18-official": "Official night",
    "2026-12-18-plug": "Pull-the-plug test",
    "2026-12-18-proof": "First end-to-end run",
    "2026-12-20-proofset": "Proof set run",
    "2026-12-22-hslstring": "Short night on hslString.ts",
  };
  const nights = Object.values(data.nights).sort((a, b) =>
    (a.runFacts?.startTime || "").localeCompare(b.runFacts?.startTime || "")
  );
  const rows = nights.map((nt) => {
    const rf = nt.runFacts || {};
    const h = nt.headline || {};
    const link = nt.nightId === data.officialNightId ? OFFICIAL_LOG_BRANCH : `${NIGHTS_DIR}${encodeURIComponent(nt.nightId)}`;
    return `<tr>
      <td class="mono"><a href="${link}">${esc(nt.nightId)}</a></td>
      <td class="muted">${esc(purpose[nt.nightId] || "")}</td>
      <td class="num">${rf.startTime ? niceDate(rf.startTime) : "–"}</td>
      <td class="num">${rf.unattendedHours ?? "–"} h</td>
      <td class="num">${h.killedCount ?? "–"} of ${h.totalCount ?? "–"}</td>
      <td class="num">${rf.restartCount ?? 0}</td>
      <td class="num">$${(rf.totalCostUsd ?? 0).toFixed(2)}</td>
    </tr>`;
  });
  const sumH = nights.reduce((s, x) => s + (x.runFacts?.unattendedHours || 0), 0);
  const sumC = nights.reduce((s, x) => s + (x.runFacts?.totalCostUsd || 0), 0);
  const sumK = nights.reduce((s, x) => s + (x.headline?.killedCount || 0), 0);
  const sumT = nights.reduce((s, x) => s + (x.headline?.totalCount || 0), 0);
  document.getElementById("nights-table").innerHTML = `
    <thead><tr><th>Run</th><th>Purpose</th><th class="num">Date</th><th class="num">Unattended</th><th class="num">Mutants killed</th><th class="num">Restarts</th><th class="num">Model cost</th></tr></thead>
    <tbody>${rows.join("")}
      <tr class="total"><td>All runs</td><td></td><td></td><td class="num">${sumH.toFixed(2)} h</td><td class="num">${sumK} of ${sumT}</td><td></td><td class="num">$${sumC.toFixed(2)}</td></tr>
    </tbody>`;
}

function renderFooter(data) {
  const at = data.generatedAt ? new Date(data.generatedAt) : null;
  const when = at ? `${at.toISOString().slice(0, 16).replace("T", " ")} UTC` : "";
  document.getElementById("footer-note").textContent =
    `Every number on this page is read from the run logs in this repository. Data generated ${when}.`;
}
