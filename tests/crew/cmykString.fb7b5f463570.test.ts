import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString regex parsing", () => {
  it("parses CMYK strings with scientific exponent notation without explicit sign in magenta component", () => {
    expect(parseCmykaString("device-cmyk(0% 1e2% 0% 0%)")).toEqual({
      r: 255,
      g: 0,
      b: 255,
      a: 1,
    });
  });
});
