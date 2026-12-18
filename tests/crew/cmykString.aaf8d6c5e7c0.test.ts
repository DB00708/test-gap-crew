import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant aaf8d6c5e7c0", () => {
  it("parses yellow component with multiple digits after decimal point and no leading integer", () => {
    expect(parseCmykaString("device-cmyk(0 0 .50 0)")).toEqual({
      r: 255,
      g: 255,
      b: 128,
      a: 1,
    });
  });
});
