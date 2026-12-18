import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant tests", () => {
  it("parses cyan non-percentage value by multiplying by 100", () => {
    expect(parseCmykaString("device-cmyk(0.5 0 0 0)")).toEqual({
      r: 128,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
