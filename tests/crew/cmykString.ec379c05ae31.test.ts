import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString cyan multi-digit scientific notation exponent", () => {
  it("parses CMYK strings with multi-digit scientific notation exponents in cyan", () => {
    expect(parseCmykaString("device-cmyk(1e10% 0% 0% 0%)")).toEqual({
      r: 0,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
