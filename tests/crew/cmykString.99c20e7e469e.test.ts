import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString scientific notation multi-digit exponent for black component", () => {
  it("parses CMYK strings with scientific notation multi-digit exponents in the black component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 1e10%)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 1,
    });
    expect(parseCmykaString("device-cmyk(0% 0% 0% 1000e-10%)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
