import { afterEach, beforeEach, describe, it } from "node:test";
import * as assert from "node:assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { extractSource, runScout } from "../src/scout.js";
import { formatTirionStart } from "../src/live.js";
import type { QueueItem } from "../src/writer.js";

const survivor = {
  id: "1",
  mutatorName: "EqualityOperator",
  replacement: "a <= b",
  location: { start: { line: 2, column: 8 }, end: { line: 2, column: 13 } },
  status: "Survived",
};

describe("Scout with an incremental report", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "scout-files-"));
    fs.mkdirSync(path.join(dir, "src"));
    for (const name of ["asked", "old"]) {
      fs.writeFileSync(path.join(dir, `src/${name}.ts`), "// top\nreturn a < b;\n");
    }
    fs.writeFileSync(
      path.join(dir, "mutation.json"),
      JSON.stringify({
        files: { "src/old.ts": { mutants: [survivor] }, "src/asked.ts": { mutants: [survivor] } },
      })
    );
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const scout = (files: string[]) =>
    runScout({
      cwd: dir,
      files,
      mutationReportPath: path.join(dir, "mutation.json"),
      strykerRunner: async () => {},
    });

  it("queues only bugs in the files it was asked for, with the original code", async () => {
    const items = await scout(["./src/asked.ts"]);
    assert.deepStrictEqual(items.map((i) => [i.file, i.original]), [["src/asked.ts", "a < b"]]);
  });
});

describe("extractSource", () => {
  it("reads code that spans lines", () => {
    const location = { start: { line: 1, column: 3 }, end: { line: 2, column: 3 } };
    assert.strictEqual(extractSource("abcd\nefgh", location), "cd\nef");
  });

  it("returns nothing without a full location", () => {
    assert.strictEqual(extractSource("abcd"), "");
    assert.strictEqual(extractSource("abcd", { start: { line: 9, column: 1 }, end: { line: 9, column: 2 } }), "");
  });
});

describe("Tirion start line for long code", () => {
  it("shows the part that changed", () => {
    const same = "x".repeat(200);
    const item = { file: "src/a.ts", line: 1, original: `${same}+y`, replacement: `${same}*y` } as QueueItem;
    const line = formatTirionStart(item, 1, "tirion")[1];
    assert.ok(line.includes("x+y  ->  "));
    assert.ok(line.endsWith("x*y"));
  });
});
