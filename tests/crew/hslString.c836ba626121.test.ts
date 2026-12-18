import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString lightness exponent parsing", () => {
  it("parses comma-separated HSL strings with exponential notation without explicit sign in lightness percentage", () => {
    expect(parseHslaString("hsl(0, 100%, 5e1%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
