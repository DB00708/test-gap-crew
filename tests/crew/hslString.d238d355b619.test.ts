import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString saturation scientific notation", () => {
  it("parses comma-separated HSL strings with scientific notation exponent without explicit sign in saturation", () => {
    expect(parseHslaString("hsl(0, 5e1%, 50%)")).toEqual({
      r: 191.25,
      g: 63.75,
      b: 63.75,
      a: 1,
    });
  });
});
