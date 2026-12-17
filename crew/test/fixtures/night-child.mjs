import * as path from "path";
import * as fs from "fs";
import { runNight } from "../../dist/src/night.js";

const tmpDir = process.argv[2];
const nightId = "night-plug";

const reportPath = path.join(tmpDir, "reports/mutation/mutation.json");

const delayMs = process.env.FAKE_VERIFIER_DELAY_MS
  ? parseInt(process.env.FAKE_VERIFIER_DELAY_MS, 10)
  : 0;

const verifierOptions = {
  gitRunner: async () => " M tests/crew/file1.test.ts",
  jestRunner: async (testFile) => {
    if (testFile.includes("file2") && delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    return { code: 0, stdout: "PASS", stderr: "" };
  },
  strykerRunner: async () => ({ status: "Killed" }),
  coverageMeasurer: async () => 100,
};

const writerOptions = {
  runner: {
    run: async (options) => {
      const prompt = options.profile?.args?.[1] || "";
      let testFile = "tests/crew/file1.test.ts";
      if (prompt.includes("src/file2.ts")) testFile = "tests/crew/file2.test.ts";
      if (prompt.includes("src/file3.ts")) testFile = "tests/crew/file3.test.ts";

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
          session_id: "ses_plug",
          usage: { turn: { estimated_usd_micros: 50000 } },
        }),
        stderr: "",
        timedOut: false,
        status: "completed",
      };
    },
  },
};

runNight({
  nightId,
  cwd: tmpDir,
  scoutOptions: { mutationReportPath: reportPath, strykerRunner: async () => {} },
  writerOptions,
  verifierOptions,
}).catch((err) => {
  console.error("Child night failed:", err);
  process.exit(1);
});
