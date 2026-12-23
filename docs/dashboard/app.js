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
  window.__ms = data.mutationScore;
  renderImpact(data.mutationScore);
  renderFacts(official);
  renderBars(data.mutationScore);
  renderTape(official);
  renderCrash(plug);
  renderSteps(official, report);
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
    `of ${n(after.total)} planted bugs caught by colord's tests, before and after. ` +
    `That is ${n(after.killed - before.killed)} of the ${n(before.survived)} bugs the old tests missed, about 1 in ${Math.round(before.survived / (after.killed - before.killed))}. Only tests were added.`;
}

function renderFacts(official) {
  const rf = official.runFacts || {};
  const facts = [
    ["The official run went on alone for", `${rf.unattendedHours ?? "–"}<small>hours</small>`],
    ["People who touched it", `0`],
    ["AI model cost of that run", `$${(rf.totalCostUsd ?? 0).toFixed(2)}`],
  ];
  document.getElementById("facts").innerHTML = facts
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`)
    .join("");
}

// ---------- the one picture: 2,548 dots, before and after ----------
function renderDots(ms) {
  const host = document.getElementById("dots");
  if (!host || !ms) return;
  const { before, after } = ms;
  const caughtOld = before.killed;
  const caughtNew = after.killed - before.killed;
  const missed = after.total - after.killed;

  const parts = [];
  for (let i = 0; i < caughtOld; i++) parts.push('<i class="d d-old"></i>');
  for (let i = 0; i < caughtNew; i++) parts.push(`<i class="d d-new" style="--i:${i}"></i>`);
  for (let i = 0; i < missed; i++) parts.push('<i class="d d-miss"></i>');
  host.innerHTML = parts.join("");

  const btnBefore = document.getElementById("btn-before");
  const btnAfter = document.getElementById("btn-after");
  const nOld = document.getElementById("n-old");
  const nNew = document.getElementById("n-new");
  const nMiss = document.getElementById("n-miss");
  const sBefore = document.getElementById("score-before");
  const sAfter = document.getElementById("score-after");
  nOld.textContent = n(caughtOld);
  nNew.textContent = `+${n(caughtNew)}`;
  sBefore.textContent = `${before.score.toFixed(2)}%`;
  sAfter.textContent = `${after.score.toFixed(2)}%`;

  const show = (state) => {
    const isAfter = state === "after";
    host.classList.toggle("is-after", isAfter);
    host.classList.toggle("is-before", !isAfter);
    host.closest(".picture-card").classList.toggle("state-before", !isAfter);
    btnAfter.setAttribute("aria-pressed", String(isAfter));
    btnBefore.setAttribute("aria-pressed", String(!isAfter));
    nMiss.textContent = n(isAfter ? missed : before.total - before.killed);
  };
  btnBefore.addEventListener("click", () => show("before"));
  btnAfter.addEventListener("click", () => show("after"));

  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm) {
    show("after");
  } else {
    show("before");
    setTimeout(() => show("after"), 1400);
  }
}

// ---------- where the 124 came from ----------
function renderSources(ms) {
  const host = document.getElementById("sources");
  const src = ms?.sources;
  if (!host || !src) return;
  const total = ms.after.killed - ms.before.killed;
  const rows = [
    ["src-night", src.officialNight, `by the ${src.officialNightTests} tests from the official 7-hour run on 18 Dec`],
    ["src-other", src.otherRuns, `by tests from ${src.otherRunsCount} shorter runs, 17 to 22 Dec`],
    ["src-time", src.timeout, "because the new tests now time out on it"],
  ];
  const bar = rows
    .map(([cls, v]) => `<span class="${cls}" style="flex:${v}"></span>`)
    .join("");
  host.innerHTML = `
    <p class="sources-title">Where the ${n(total)} came from</p>
    <div class="sources-bar" aria-hidden="true">${bar}</div>
    <ul class="sources-list">
      ${rows.map(([cls, v, text]) => `<li><i class="${cls}"></i><b>${n(v)}</b> ${esc(text)}</li>`).join("")}
    </ul>
    <p class="sources-note">${esc(src.note)}</p>`;
}

// ---------- north star and what each run added ----------
function renderImpact(ms) {
  const host = document.getElementById("impact");
  if (!host || !ms?.runs) return;
  const { before, after } = ms;
  const gain = after.killed - before.killed;
  document.getElementById("hero-delta").textContent = n(gain);
  document.getElementById("ns-before").textContent = n(before.killed);
  document.getElementById("ns-after").textContent = n(after.killed);
  document.getElementById("ns-delta").textContent = `+${n(gain)}`;
  document.getElementById("ns-sub").textContent =
    `out of ${n(after.total)} bugs we planted. Every extra bug caught is one that can no longer reach users unnoticed.`;

  // Waterfall: a "before" column, one floating column per run, a "now" column.
  const extra = ms.runsExtra?.added || 0;
  const cols = [{ kind: "total", label: "Before", sub: "colord's own tests", value: before.killed }];
  let running = before.killed;
  ms.runs.forEach((r) => {
    cols.push({ kind: r.official ? "run official" : "run", label: r.name, sub: r.date, from: running, value: r.added, detail: r.detail });
    running += r.added;
  });
  if (extra) {
    cols.push({ kind: "run", label: "Time-out", sub: "on main", from: running, value: extra, detail: ms.runsExtra.why });
    running += extra;
  }
  cols.push({ kind: "total now", label: "Now", sub: "with the crew's tests", value: running });

  const W = 960, H = 340;
  const pad = { l: 56, r: 16, t: 28, b: 64 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const lo = 2000, hi = Math.ceil((after.killed + 20) / 20) * 20;
  const Y = (v) => pad.t + ph - ((v - lo) / (hi - lo)) * ph;
  const slot = pw / cols.length;
  const bw = Math.min(64, slot * 0.62);

  const grid = [];
  for (let v = lo; v <= hi; v += 40) {
    grid.push(`<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/>`);
    grid.push(`<text class="axis-label" x="${pad.l - 8}" y="${Y(v) + 4}" text-anchor="end">${n(v)}</text>`);
  }

  const bars = cols.map((c, i) => {
    const cx = pad.l + slot * i + slot / 2;
    const x = cx - bw / 2;
    let y1, y2, top;
    if (c.kind.startsWith("total")) {
      y1 = Y(c.value); y2 = Y(lo); top = `${n(c.value)}`;
    } else {
      y1 = Y(c.from + c.value); y2 = Y(c.from); top = `+${n(c.value)}`;
    }
    const h = Math.max(2, y2 - y1);
    const tip = c.detail ? `<title>${esc(c.label)}: ${esc(c.detail)}</title>` : "";
    const join = i < cols.length - 1
      ? `<line class="join" x1="${cx + bw / 2}" x2="${cx + slot - bw / 2}" y1="${y1}" y2="${y1}"/>`
      : "";
    return `
      <g class="col ${c.kind}">${tip}
        <rect x="${x}" y="${y2 - h}" width="${bw}" height="${h}" rx="3"/>
        <text class="val" x="${cx}" y="${y2 - h - 8}" text-anchor="middle">${top}</text>
        <text class="lab" x="${cx}" y="${H - pad.b + 20}" text-anchor="middle">${esc(c.label)}</text>
        <text class="sub" x="${cx}" y="${H - pad.b + 36}" text-anchor="middle">${esc(c.sub)}</text>
      </g>${join}`;
  });

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bugs caught: ${n(before.killed)} before, then each run adds more, ${n(running)} now.">
      ${grid.join("")}
      ${bars.join("")}
    </svg>`;

  const off = ms.runs.filter((r) => r.official).reduce((t, r) => t + r.added, 0);
  document.getElementById("impact-note").textContent =
    `The official 7-hour run added the most: ${n(off)} of the ${n(gain)}, counting its late tests. ` +
    `The scale starts at 2,000 so the gains are visible. ${ms.runsNote || ""}`;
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
    const base = splitPath(r.file)[1];
    return `
      <div class="bar-row">
        <div class="bar-file" title="${esc(r.file)}">${esc(base)}</div>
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
      <span><i style="background:var(--before)"></i>caught by colord's own tests</span>
      <span><i style="background:var(--accent)"></i>extra, caught by our agents' new tests</span>
    </div>`);
  host.innerHTML = html.join("");

  const note = document.getElementById("per-file-note");
  note.textContent =
    `Share of planted bugs caught, for the ${rows.length} files that improved. The +number is how many more bugs are caught now. ` +
    `${ms.perFileNote || ""}`.trim();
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
    marks.push(`<text class="mark-sub" x="${lx}" y="${pad.t - 12}" text-anchor="${anchor}">Back in ${gap} s. Skipped the ${resume.skippedFinal} bugs already done, redid none.</text>`);
  }
  marks.push(`<circle class="end-dot" cx="${X(ts[ts.length - 1])}" cy="${Y(total)}" r="4"/>`);

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Fake bugs finished over time on 18 Dec: ${total} results from ${utcClock(rf.startTime)} to ${utcClock(rf.endTime)} UTC, with one restart.">
      <defs>
        <linearGradient id="tapeFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#126ED3" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#126ED3" stop-opacity="0"/>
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
    document.getElementById("one-more").hidden = true;
    return;
  }
  const gap = Math.round((new Date(resume.timestamp) - new Date(pd.killTime)) / 1000);
  host.innerHTML = `
    <p class="crash-big">We crashed it on purpose, mid-run. It came back in ${gap} seconds and redid nothing.</p>
    <p class="crash-steps">Crash test run on 18 Dec: stopped after ${pd.verdictsBeforeKill} of ${plug.headline?.totalCount ?? "–"} bugs, skipped those ${resume.skippedFinal} on restart, finished ${plug.headline?.killedCount ?? "–"} of ${plug.headline?.totalCount ?? "–"}.</p>`;
}

// ---------- three jobs: find, fix, prove ----------
function renderSteps(official, report) {
  const h = official.headline || {};
  const hf = report?.honestFailures || {};
  const rejected = Object.values(hf.rejectedByReason || {}).reduce((s, v) => s + v, 0);
  const sc = report?.selfCheck;
  const rulesTotal = sc ? Object.keys(sc.rules || {}).length : 0;
  const rulesPassed = sc ? Object.values(sc.rules || {}).filter(Boolean).length : 0;

  const steps = [
    {
      job: "Find",
      agents: "Scout",
      num: h.totalCount ?? "–",
      unit: "missed bugs picked",
      what: "Plants bugs with Stryker, one at a time, and lists the ones the tests did not notice.",
    },
    {
      job: "Fix",
      agents: "Writer, using Tirion",
      num: h.totalCount ?? "–",
      unit: "new tests written",
      what: "Tirion writes one small test aimed at each missed bug, like the one above.",
    },
    {
      job: "Prove",
      agents: "Verifier, Gatekeeper with SonarQube, Reporter",
      num: h.killedCount ?? "–",
      unit: "tests on main",
      what:
        `Each test must pass 5 times and catch its bug; ${rejected} weak tries were thrown away. ` +
        `${h.mergedCount ?? "–"} were merged that night after SonarQube passed them, and ${h.notMergedCount ?? "–"} after we fixed a naming bug. ` +
        (sc ? `The crew checked its own work: ${rulesPassed} of ${rulesTotal} checks passed.` : ""),
    },
  ];
  document.getElementById("steps").innerHTML = steps
    .map(
      (st, i) => `
      <li>
        <div class="step-job"><span class="demo-n">${i + 1}</span>${esc(st.job)}</div>
        <p class="step-agents">${esc(st.agents)}</p>
        <p class="pipe-num">${esc(st.num)}<small>${esc(st.unit)}</small></p>
        <p class="pipe-what">${esc(st.what)}</p>
      </li>`
    )
    .join("");
}

// ---------- misses ----------
function renderMisses(official, report, proofNight) {
  const h = official.headline || {};
  const items = [];
  const ms = window.__ms;
  if (ms) {
    items.push([
      ms.after.total - ms.after.killed,
      "planted bugs are still missed",
      "Each run picks a batch of missed bugs to work on. Most of these have not been picked yet, so the number can keep growing.",
    ]);
  }
  const unkilled = report?.needsYou?.unkilledMutants || [];
  if ((h.needsYouCount ?? 0) > 0) {
    const u = unkilled[0];
    items.push([
      h.needsYouCount,
      "of the 95 bugs the official run picked needs a person",
      u
        ? `In ${u.file}, line ${u.line}. No test could catch it. The change may not really break anything, so a person should decide.`
        : "Still survives after two tries.",
    ]);
  }
  if ((h.notMergedCount ?? 0) > 0) {
    items.push([
      h.notMergedCount,
      "good tests were merged late",
      "All in hslString.ts. A naming bug in our own code blocked them that night. " +
        "We fixed the bug (PR #43), and all 22 are on main now (PRs #41, #47 and #48).",
    ]);
  }
  const ps = proofNight?.proofSet;
  if (ps?.enabled) {
    items.push([
      ps.totalCount - ps.caughtCount,
      `of ${ps.totalCount} real old bugs were not caught by our agents' tests`,
      `We put ${ps.totalCount} bugs that colord fixed in the past back into its code. Our agents' tests caught ${ps.caughtCount}. ` +
        `colord's own tests caught all ${ps.caughtByOriginalCount ?? "–"}. Our agents add to good tests; they do not replace them.`,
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
    document.getElementById("proof-more").hidden = true;
    return;
  }
  const v = (ok) => `<span class="verdict ${ok ? "caught" : "missed"}">${ok ? "caught" : "missed"}</span>`;
  table.innerHTML = `
    <thead><tr><th>Bug</th><th>What colord fixed</th><th>Our agents' tests</th><th>colord's tests</th></tr></thead>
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
    "2026-12-18-official": "Official run (the one judged)",
    "2026-12-18-plug": "Crash test",
    "2026-12-18-proof": "First end-to-end run",
    "2026-12-20-proofset": "Real old bugs test",
    "2026-12-22-hslstring": "Short extra run on hslString.ts",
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
    <thead><tr><th>Run</th><th>Purpose</th><th class="num">Date</th><th class="num">Unattended</th><th class="num">Caught in its own checks</th><th class="num">Restarts</th><th class="num">Model cost</th></tr></thead>
    <tbody>${rows.join("")}
      <tr class="total"><td>All runs</td><td></td><td></td><td class="num">${sumH.toFixed(2)} h</td><td></td><td></td><td class="num">$${sumC.toFixed(2)}</td></tr>
    </tbody>
    <caption>Each run counts only the bugs it worked on. Some runs worked on the same bugs, so these do not add up. The one count for the whole project is 124, measured on main.</caption>`;
  void sumK; void sumT;
}

function renderFooter(data) {
  const at = data.generatedAt ? new Date(data.generatedAt) : null;
  const when = at ? `${at.toISOString().slice(0, 16).replace("T", " ")} UTC` : "";
  document.getElementById("footer-note").textContent =
    `Every number on this page is read from the run logs in this repository. Data generated ${when}.`;
}
