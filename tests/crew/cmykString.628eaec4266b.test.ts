import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant test", () => {
  it("parses CMYK strings with scientific notation exponent in the key component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 1e1%)")).toEqual({
      r: 230,
      g: 230,
      b: 230,
      a: 1,
    });
  });
});
