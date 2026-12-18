import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString alpha multi-digit scientific notation", () => {
  it("parses CMYK strings with multi-digit scientific notation exponents in alpha component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0% / 5e-01)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 0.5,
    });
  });
});
