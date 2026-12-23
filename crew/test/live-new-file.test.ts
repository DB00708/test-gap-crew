import { describe, it } from "node:test";
import * as assert from "assert";
import { formatTirionResult } from "../src/live.js";

describe("live view of a new test file", () => {
  const newFile = [
    'import { parseHwbaString } from "../../src/colorModels/hwbString";',
    "",
    'it("rejects junk", () => {',
    '  expect(parseHwbaString("x hwb(0 0% 0%)")).toBeNull();',
    "});",
    "",
  ].join("\n");

  it("prints the test code without imports and blank lines", () => {
    const lines = formatTirionResult({ status: "proposed", exitCode: 0, diff: newFile });
    assert.deepStrictEqual(lines, [
      "TIRION finished: proposed",
      '    it("rejects junk", () => {',
      '      expect(parseHwbaString("x hwb(0 0% 0%)")).toBeNull();',
      "    });",
    ]);
  });

  it("prints at most 12 lines of a new file", () => {
    const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n");
    const lines = formatTirionResult({ status: "proposed", exitCode: 0, diff: long });
    assert.strictEqual(lines.length, 13);
  });
});
