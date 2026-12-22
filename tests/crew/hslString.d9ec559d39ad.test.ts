import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString saturation scientific notation in space syntax", () => {
  it("parses space-separated HSL strings with explicit sign in exponent saturation", () => {
    expect(parseHslaString("hsl(0 1e+2% 50%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
