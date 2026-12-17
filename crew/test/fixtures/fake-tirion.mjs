#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const behavior = process.env.FAKE_TIRION_BEHAVIOR || "success";
const rawDelay = process.env.FAKE_TIRION_DELAY_MS || "0";
const delayMs = Number.parseInt(rawDelay, 10);

if (delayMs > 0) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
}

let prompt = "";
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--prompt" || args[i] === "-p") {
    prompt = args[i + 1] || "";
    break;
  }
}

if (behavior === "timeout" || behavior === "hang") {
  // Keep process alive until killed by signal
  setInterval(() => {}, 60000);
  await new Promise(() => {});
} else if (behavior === "exit75") {
  console.log(
    JSON.stringify({
      outcome: { status: "failed" },
      exit_code: 75,
      exit_classification: "connection_lost",
      final_text: "Connection to model provider lost",
    })
  );
  process.exit(75);
} else if (behavior === "config_error") {
  console.log(
    JSON.stringify({
      outcome: { status: "failed" },
      exit_code: 2,
      exit_classification: "config_error",
      final_text: "Invalid configuration or command line",
    })
  );
  process.exit(2);
} else if (behavior === "failure" || behavior === "fail") {
  console.log(
    JSON.stringify({
      outcome: { status: "failed" },
      exit_code: 1,
      exit_classification: "failed",
      final_text: "Tirion failed or asked a question",
      session_id: "sess-fake-fail-123",
      usage: { turn: { estimated_usd_micros: 10000 } },
    })
  );
  process.exit(1);
} else if (behavior === "no_change") {
  console.log(
    JSON.stringify({
      outcome: { status: "completed" },
      exit_code: 0,
      exit_classification: "success",
      final_text: "Finished run with no file changes",
      session_id: "sess-fake-nochange-123",
      usage: { turn: { estimated_usd_micros: 20000 } },
    })
  );
  process.exit(0);
} else {
  // Default: success
  const match = prompt.match(/Test File Path:\s*([^\s\n]+)/);
  if (match && match[1]) {
    const testFilePath = match[1];
    const dir = path.dirname(testFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.appendFileSync(
      testFilePath,
      "\n// Fake test written by fake-tirion\n"
    );
  }

  console.log(
    JSON.stringify({
      outcome: { status: "completed" },
      exit_code: 0,
      exit_classification: "success",
      final_text: "Generated test file successfully",
      session_id: "sess-fake-succ-123",
      usage: { turn: { estimated_usd_micros: 50000 } },
    })
  );
  process.exit(0);
}
