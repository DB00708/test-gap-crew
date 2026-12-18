import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant test", () => {
  it("parses CMYK strings with leading decimal point without integer part in cyan component", () => {
    expect(parseCmykaString("device-cmyk(.5% 0% 0% 0%)")).toEqual({
      r: 254,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
