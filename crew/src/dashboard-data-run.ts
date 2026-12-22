import * as fs from "fs";
import * as path from "path";
import { buildDashboardData } from "./dashboard-data.js";

function run(): void {
  const docsDir = path.resolve(process.cwd(), "docs");
  const data = buildDashboardData(docsDir);

  const dashboardDir = path.join(docsDir, "dashboard");
  if (!fs.existsSync(dashboardDir)) {
    fs.mkdirSync(dashboardDir, { recursive: true });
  }

  const outputPath = path.join(dashboardDir, "data.json");
  fs.writeFileSync(outputPath, JSON.stringify(data, null, 2), "utf-8");
  console.log(`Wrote dashboard data to ${outputPath}`);
}

run();
