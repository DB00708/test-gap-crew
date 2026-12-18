import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher scientific notation lightness", () => {
  it("parses comma-separated HSL strings with scientific notation lightness containing explicit sign exponent", () => {
    expect(parseHslaString("hsl(120, 100%, 5e+1%)")).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
