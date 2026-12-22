document.addEventListener("DOMContentLoaded", () => {
  fetch("dashboard/data.json")
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to load data.json: ${res.statusText}`);
      }
      return res.json();
    })
    .then((data) => {
      renderDashboard(data);
    })
    .catch((err) => {
      console.error("Dashboard data load error:", err);
      // Fallback try loading relative
      fetch("data.json")
        .then((res) => res.json())
        .then((data) => renderDashboard(data))
        .catch((err2) => {
          document.body.innerHTML = `<div style="padding: 24px; color: red;">Failed to load dashboard data: ${err.message}</div>`;
        });
    });
});

function renderDashboard(data) {
  const officialNight = data.nights[data.officialNightId] || {};
  const plugNight = data.nights[data.plugNightId] || {};
  const proofSetNight = data.latestProofSetNightId ? data.nights[data.latestProofSetNightId] : null;

  renderHeroCards(data, officialNight);
  renderTimelineChart(officialNight);
  renderPlugSection(plugNight);
  renderFileScoresTable(officialNight);
  renderProofSet(proofSetNight);
  renderHonestMisses(officialNight, proofSetNight);
  renderFooter(data);
}

function formatUTC(isoString) {
  if (!isoString) return "N/A";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString;
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const mins = String(d.getUTCMinutes()).padStart(2, "0");
  const secs = String(d.getUTCSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${mins}:${secs} UTC`;
}

function formatShortTime(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString;
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const mins = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${mins} UTC`;
}

function renderHeroCards(data, officialNight) {
  const container = document.getElementById("hero-cards");
  if (!container) return;

  const cardsHtml = [];

  // 1. Mutation Score (if present)
  if (data.mutationScore) {
    const before = data.mutationScore.before.score;
    const after = data.mutationScore.after.score;
    cardsHtml.push(`
      <div class="stat-card">
        <div class="stat-label">Mutation Score</div>
        <div class="stat-value">${before}% → ${after}%</div>
        <div class="stat-unit">score boost</div>
      </div>
    `);
  }

  // 2. Surviving Mutants: worked on -> left
  const fileScoresTotal = officialNight.fileScores?.total;
  const workedOn = fileScoresTotal?.survivingMutantsWorkedOn ?? officialNight.headline?.totalCount ?? 0;
  const killed = fileScoresTotal?.killed ?? officialNight.headline?.killedCount ?? 0;
  const left = workedOn - killed;

  cardsHtml.push(`
    <div class="stat-card">
      <div class="stat-label">Surviving Mutants</div>
      <div class="stat-value">${workedOn} → ${left}</div>
      <div class="stat-unit">mutants left</div>
    </div>
  `);

  // 3. Tests merged to main
  const merged = officialNight.headline?.mergedCount ?? fileScoresTotal?.merged ?? 0;
  cardsHtml.push(`
    <div class="stat-card">
      <div class="stat-label">Merged to Main</div>
      <div class="stat-value">${merged}</div>
      <div class="stat-unit">tests</div>
    </div>
  `);

  // 4. Unattended hours
  const hours = officialNight.runFacts?.unattendedHours ?? 0;
  cardsHtml.push(`
    <div class="stat-card">
      <div class="stat-label">Unattended Time</div>
      <div class="stat-value">${hours}</div>
      <div class="stat-unit">hours</div>
    </div>
  `);

  // 5. Human touches (always 0)
  cardsHtml.push(`
    <div class="stat-card">
      <div class="stat-label">Human Inputs During the Run</div>
      <div class="stat-value">0</div>
      <div class="stat-unit">touches</div>
    </div>
  `);

  // 6. Cost
  const cost = officialNight.runFacts?.totalCostUsd ?? 0;
  cardsHtml.push(`
    <div class="stat-card">
      <div class="stat-label">Run Cost</div>
      <div class="stat-value">$${cost.toFixed(2)}</div>
      <div class="stat-unit">USD</div>
    </div>
  `);

  container.innerHTML = cardsHtml.join("");
}

function renderTimelineChart(officialNight) {
  const container = document.getElementById("timeline-chart-container");
  if (!container) return;

  const timestamps = officialNight.verdictTimestamps || [];
  if (timestamps.length === 0) {
    container.innerHTML = "<p>No timeline data available.</p>";
    return;
  }

  const startIso = officialNight.runFacts?.startTime || timestamps[0];
  const endIso = officialNight.runFacts?.endTime || timestamps[timestamps.length - 1];

  const tStart = new Date(startIso).getTime();
  const tEnd = new Date(endIso).getTime();
  const duration = Math.max(tEnd - tStart, 1);

  const width = 800;
  const height = 280;
  const pad = { top: 30, right: 30, bottom: 50, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const totalMutants = timestamps.length;

  // Build line points
  const points = [];
  points.push({ x: pad.left, y: pad.top + plotH }); // Start at (0, 0)

  timestamps.forEach((ts, idx) => {
    const t = new Date(ts).getTime();
    const count = idx + 1;
    const x = pad.left + Math.min(Math.max((t - tStart) / duration, 0), 1) * plotW;
    const y = pad.top + plotH - (count / totalMutants) * plotH;
    points.push({ x, y });
  });

  // SVG Path data
  const lineD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaD = `${lineD} L ${points[points.length - 1].x.toFixed(1)} ${pad.top + plotH} L ${pad.left} ${pad.top + plotH} Z`;

  // Put a marker label on the left of its line when the line is near the right edge,
  // so the label is not cut off by the chart border.
  const labelAnchor = (x) => (x > width * 0.65 ? "end" : "start");
  const labelX = (x) => (x > width * 0.65 ? x - 4 : x + 4);

  // Segment markers
  const segmentMarkers = (officialNight.segmentEndedTimestamps || []).map((ts) => {
    const t = new Date(ts).getTime();
    const x = pad.left + Math.min(Math.max((t - tStart) / duration, 0), 1) * plotW;
    return `
      <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + plotH}" stroke="#d97706" stroke-width="2" stroke-dasharray="4 4"/>
      <text x="${labelX(x)}" text-anchor="${labelAnchor(x)}" y="${pad.top + 16}" fill="#d97706" font-size="11" font-weight="700">Segment Pause (${formatShortTime(ts)})</text>
    `;
  }).join("");

  // Resume markers
  const resumeMarkers = (officialNight.resumedTimestamps || []).map((ts) => {
    const t = new Date(ts).getTime();
    const x = pad.left + Math.min(Math.max((t - tStart) / duration, 0), 1) * plotW;
    return `
      <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + plotH}" stroke="#16a34a" stroke-width="2" stroke-dasharray="4 4"/>
      <text x="${labelX(x)}" text-anchor="${labelAnchor(x)}" y="${pad.top + 32}" fill="#16a34a" font-size="11" font-weight="700">Resumed (${formatShortTime(ts)})</text>
    `;
  }).join("");

  // Y-axis gridlines & labels
  const yTicks = [0, Math.round(totalMutants / 2), totalMutants];
  const yGrid = yTicks.map((val) => {
    const y = pad.top + plotH - (val / totalMutants) * plotH;
    return `
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="2 2"/>
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11">${val}</text>
    `;
  }).join("");

  const svgHtml = `
    <div class="timeline-container">
      <svg class="timeline-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--primary-color)" stop-opacity="0.3"/>
            <stop offset="100%" stop-color="var(--primary-color)" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${yGrid}
        <path d="${areaD}" fill="url(#lineGrad)" />
        <path d="${lineD}" fill="none" stroke="var(--primary-color)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        ${segmentMarkers}
        ${resumeMarkers}
        <!-- X Axis labels -->
        <text x="${pad.left}" y="${height - 12}" fill="var(--text-muted)" font-size="12" font-weight="600">${formatShortTime(startIso)}</text>
        <text x="${width - pad.right}" y="${height - 12}" text-anchor="end" fill="var(--text-muted)" font-size="12" font-weight="600">${formatShortTime(endIso)}</text>
      </svg>
    </div>
  `;

  container.innerHTML = svgHtml;
}

function renderPlugSection(plugNight) {
  const container = document.getElementById("plug-content");
  if (!container) return;

  const plugDetails = plugNight.plugDetails;
  const resumedTs = (plugNight.resumedTimestamps && plugNight.resumedTimestamps[0]) || "";
  const killTime = plugDetails?.killTime || "";
  const skippedFinal = plugDetails?.skippedFinal ?? 0;
  const verdictsBefore = plugDetails?.verdictsBeforeKill ?? 0;

  const sentence = `kill -9 after ${verdictsBefore} verdicts (${formatUTC(killTime)}) → restart → resumed (${formatUTC(resumedTs)}), skipped ${skippedFinal} finished keys, 0 repeated`;

  container.innerHTML = `
    <div class="plug-box">
      <div class="plug-sentence">${sentence}</div>
      <div class="plug-timestamps">
        <div class="plug-ts-item">SIGKILL Executed: <strong>${formatUTC(killTime)}</strong></div>
        <div class="plug-ts-item">System Resumed: <strong>${formatUTC(resumedTs)}</strong></div>
        <div class="plug-ts-item">Skipped Completed Keys: <strong>${skippedFinal}</strong></div>
        <div class="plug-ts-item">Repeated Work: <strong>0</strong></div>
      </div>
    </div>
  `;
}

function renderFileScoresTable(officialNight) {
  const container = document.getElementById("file-scores-table-container");
  if (!container) return;

  const fileScores = officialNight.fileScores;
  if (!fileScores || !fileScores.files || fileScores.files.length === 0) {
    container.innerHTML = "<p>No file score data available.</p>";
    return;
  }

  const rowsHtml = fileScores.files.map((item) => {
    const workedOn = item.survivingMutantsWorkedOn ?? 0;
    const killed = item.killed ?? 0;
    const merged = item.merged ?? 0;
    const needsYou = item.needsYou ?? 0;
    const notMerged = item.notMerged ?? 0;
    const percentKilled = workedOn > 0 ? Math.round((killed / workedOn) * 100) : 0;

    return `
      <tr>
        <td><code>${item.file}</code></td>
        <td>${workedOn}</td>
        <td>${killed}</td>
        <td>${merged}</td>
        <td>${needsYou}</td>
        <td>${notMerged}</td>
        <td>
          <div class="progress-bar-container" title="${percentKilled}% killed">
            <div class="progress-bar-fill" style="width: ${percentKilled}%"></div>
          </div>
          <span style="font-size: 0.8rem; margin-left: 6px; color: var(--text-muted);">${percentKilled}%</span>
        </td>
      </tr>
    `;
  }).join("");

  const total = fileScores.total || {};
  const totalWorkedOn = total.survivingMutantsWorkedOn ?? 0;
  const totalKilled = total.killed ?? 0;
  const totalMerged = total.merged ?? 0;
  const totalNeedsYou = total.needsYou ?? 0;
  const totalNotMerged = total.notMerged ?? 0;
  const totalPercent = totalWorkedOn > 0 ? Math.round((totalKilled / totalWorkedOn) * 100) : 0;

  const tableHtml = `
    <table>
      <thead>
        <tr>
          <th>File</th>
          <th>Worked On</th>
          <th>Killed</th>
          <th>Merged</th>
          <th>Needs You</th>
          <th>Not Merged</th>
          <th>Score Bar</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr class="total-row">
          <td>Total</td>
          <td>${totalWorkedOn}</td>
          <td>${totalKilled}</td>
          <td>${totalMerged}</td>
          <td>${totalNeedsYou}</td>
          <td>${totalNotMerged}</td>
          <td>
            <div class="progress-bar-container" title="${totalPercent}% killed">
              <div class="progress-bar-fill" style="width: ${totalPercent}%"></div>
            </div>
            <span style="font-size: 0.8rem; margin-left: 6px; color: var(--text-muted);">${totalPercent}%</span>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  container.innerHTML = tableHtml;
}

function renderProofSet(proofSetNight) {
  const container = document.getElementById("proofset-content");
  if (!container) return;

  if (!proofSetNight || !proofSetNight.proofSet || !proofSetNight.proofSet.enabled) {
    container.innerHTML = "<p>Proof set evaluation is disabled for this run.</p>";
    return;
  }

  const ps = proofSetNight.proofSet;
  const details = ps.details || [];
  const caughtCount = ps.caughtCount ?? 0;
  const totalCount = ps.totalCount ?? details.length;

  const rowsHtml = details.map((bug) => {
    const isObject = typeof bug === "object" && bug !== null;
    const id = isObject ? bug.id : String(bug);
    const changelog = isObject ? bug.changelog : "";
    const caughtByCrew = isObject ? bug.caughtByCrew : false;
    const caughtByOriginal = isObject ? bug.caughtByOriginal : true;

    return `
      <tr>
        <td><code>${id}</code></td>
        <td>${changelog}</td>
        <td>
          <span class="badge ${caughtByCrew ? 'badge-yes' : 'badge-no'}">
            ${caughtByCrew ? 'YES' : 'NO'}
          </span>
        </td>
        <td>
          <span class="badge ${caughtByOriginal ? 'badge-yes' : 'badge-no'}">
            ${caughtByOriginal ? 'YES' : 'NO'}
          </span>
        </td>
      </tr>
    `;
  }).join("");

  container.innerHTML = `
    <div class="proofset-summary">
      Caught ${caughtCount} of ${totalCount} real-world bugs
    </div>
    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Bug ID</th>
            <th>Changelog Description</th>
            <th>Caught by Crew Tests</th>
            <th>Caught by Original Tests</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;
}

function renderHonestMisses(officialNight, proofSetNight) {
  const container = document.getElementById("honest-misses-content");
  if (!container) return;

  const needsYou = officialNight.headline?.needsYouCount ?? officialNight.fileScores?.total?.needsYou ?? 0;
  const killedNotMerged = officialNight.headline?.notMergedCount ?? officialNight.fileScores?.total?.notMerged ?? 0;

  let proofSetMisses = 0;
  if (proofSetNight && proofSetNight.proofSet && proofSetNight.proofSet.enabled) {
    const ps = proofSetNight.proofSet;
    proofSetMisses = (ps.totalCount ?? 0) - (ps.caughtCount ?? 0);
  }

  container.innerHTML = `
    <div class="miss-card">
      <h3>Needs You <span class="miss-count amber">${needsYou}</span></h3>
      <p>Mutants where test generation timed out or required complex human domain context.</p>
    </div>
    <div class="miss-card">
      <h3>Killed But Not Merged <span class="miss-count amber">${killedNotMerged}</span></h3>
      <p>Verified tests that killed mutants, but were not merged due to branch caps or pending PR queues.</p>
    </div>
    <div class="miss-card">
      <h3>Proof Set Misses <span class="miss-count red">${proofSetMisses}</span></h3>
      <p>Historical bugs in the benchmark proof set that crew tests did not trigger or catch.</p>
    </div>
  `;
}

function renderFooter(data) {
  const el = document.getElementById("footer-gen-time");
  if (el && data.generatedAt) {
    el.textContent = `Generated automatically at ${formatUTC(data.generatedAt)}`;
  }
}
