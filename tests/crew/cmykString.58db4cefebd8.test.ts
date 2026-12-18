import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString multiple spaces between magenta and yellow", () => {
  it("parses CMYK strings with multiple spaces between magenta and yellow components", () => {
    expect(parseCmykaString("device-cmyk(0% 0%  0% 0%)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
