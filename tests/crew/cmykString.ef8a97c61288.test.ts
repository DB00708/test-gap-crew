import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString regex decimal alpha parsing", () => {
  it("parses CMYK strings with multi-digit fractional alpha values starting with a decimal point", () => {
    expect(parseCmykaString("device-cmyk(0% 100% 100% 0% / .25)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.25,
    });
  });
});
