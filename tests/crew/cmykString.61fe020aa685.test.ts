import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant tests", () => {
  it("parses CMYK strings with multiple whitespace characters between the first and second color components", () => {
    expect(parseCmykaString("device-cmyk(0%  100% 100% 0%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
