import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString cyan scientific notation", () => {
  it("parses CMYK strings with scientific notation in the cyan component", () => {
    expect(parseCmykaString("device-cmyk(1e2% 0% 0% 0%)")).toEqual({
      r: 0,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
