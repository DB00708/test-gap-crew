import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString scientific notation", () => {
  it("parses CMYK strings with scientific notation exponents containing explicit sign", () => {
    expect(parseCmykaString("device-cmyk(1e+2% 0% 0% 0%)")).toEqual({
      r: 0,
      g: 255,
      b: 255,
      a: 1,
    });
    expect(parseCmykaString("device-cmyk(1000e-1% 0% 0% 0%)")).toEqual({
      r: 0,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
