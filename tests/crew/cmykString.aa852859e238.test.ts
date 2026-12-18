import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString yellow scientific notation with explicit sign", () => {
  it("parses CMYK strings with scientific notation exponents containing explicit sign in the yellow component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 1e+2% 0%)")).toEqual({
      r: 255,
      g: 255,
      b: 0,
      a: 1,
    });
    expect(parseCmykaString("device-cmyk(0% 0% 1000e-1% 0%)")).toEqual({
      r: 255,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
