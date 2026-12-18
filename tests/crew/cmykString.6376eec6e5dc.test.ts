import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString magenta scientific notation", () => {
  it("parses CMYK strings with multi-digit exponents in scientific notation for the magenta component", () => {
    expect(parseCmykaString("device-cmyk(0% 1e10% 0% 0%)")).toEqual({
      r: 255,
      g: 0,
      b: 255,
      a: 1,
    });
  });
});
