import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString yellow scientific notation exponent", () => {
  it("parses CMYK strings with yellow component exponents having multiple digits", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 1e10% 0%)")).toEqual({
      r: 255,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
