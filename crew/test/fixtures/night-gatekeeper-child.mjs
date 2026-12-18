import * as path from "path";
import * as fs from "fs";
import { runNight } from "../../dist/src/night.js";

const tmpDir = process.argv[2];
const nightId = "night-plug-gk";

const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");

const verifierOptions = {
  gitRunner: async () => "",
  jestRunner: async () => ({ code: 0, stdout: "PASS", stderr: "" }),
  strykerRunner: async () => ({ status: "Killed" }),
  coverageMeasurer: async () => 100,
};

const writerOptions = {
  runner: {
    run: async (options) => {
      const prompt = options.profile?.args?.[1] || "";
      const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
      let testFile = match ? match[1] : "tests/crew/file1.test.ts";

      fs.mkdirSync(path.join(tmpDir, path.dirname(testFile)), { recursive: true });
      fs.writeFileSync(
        path.join(tmpDir, testFile),
        "test('x', () => expect(1).toBe(1));",
        "utf-8"
      );

      return {
        exitCode: 0,
        stdout: JSON.stringify({
          outcome: { status: "completed" },
          exit_code: 0,
          session_id: "ses_plug_gk",
          usage: { turn: { estimated_usd_micros: 50000 } },
        }),
        stderr: "",
        timedOut: false,
        status: "completed",
      };
    },
  },
};

const delayMs = process.env.FAKE_GK_DELAY_MS
  ? parseInt(process.env.FAKE_GK_DELAY_MS, 10)
  : 3000;

const githubClient = {
  findOpenPullRequest: async () => ({ number: 200, headSha: "sha200", state: "open" }),
  createPullRequest: async (branch, title, body) => {
    return { number: 200, headSha: "sha200", state: "open" };
  },
  getCheckStatus: async () => ({
    completed: true,
    success: true,
    ci: "pass",
    sonarGate: "OK",
  }),
  mergePullRequest: async (prNumber) => {
    return true;
  },
};

const reporterOptions = {
  webhookUrl: "http://fake.webhook/digest",
  webhookSender: async () => {
    fs.writeFileSync(path.join(tmpDir, "gk_merged.marker"), "merged", "utf-8");
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  },
};

runNight({
  nightId,
  cwd: tmpDir,
  scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
  writerOptions,
  verifierOptions,
  githubClient,
  gatekeeperOptions: { gitRunner: async () => "", maxWaitMs: 10, pollIntervalMs: 0 },
  reporterOptions,
}).catch((err) => {
  console.error("Child night failed:", err);
  process.exit(1);
});
