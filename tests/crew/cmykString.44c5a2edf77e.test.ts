import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString key scientific notation without sign", () => {
  it("parses CMYK strings with scientific notation without exponent sign in key component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 1e2%)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
