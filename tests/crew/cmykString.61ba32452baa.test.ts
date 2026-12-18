import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant test", () => {
  it("parses CMYK strings with decimals lacking leading zero and multiple digits in cyan component", () => {
    expect(parseCmykaString("device-cmyk(.25 0 0 0)")).toEqual({
      r: 191,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
