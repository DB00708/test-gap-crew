import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher scientific notation lightness", () => {
  it("parses comma-separated HSL strings with scientific notation in lightness containing digit exponents", () => {
    expect(parseHslaString("hsl(0, 100%, 5e1%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
