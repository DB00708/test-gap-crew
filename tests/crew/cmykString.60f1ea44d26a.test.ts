import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant test", () => {
  it("parses CMYK strings with multiple decimal digits in the cyan component", () => {
    expect(parseCmykaString("device-cmyk(0.25% 0% 0% 0%)")).toEqual({
      r: 254,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
