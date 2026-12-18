import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString alpha scientific notation", () => {
  it("parses CMYK strings with scientific notation exponents containing explicit sign in alpha component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0% / 5e-1)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 0.5,
    });
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0% / 1e+0)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
