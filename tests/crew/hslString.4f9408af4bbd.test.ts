import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString saturation exponent parsing", () => {
  it("parses comma-separated HSL strings with exponential notation including sign in saturation", () => {
    expect(parseHslaString("hsl(0, 1e+2%, 50%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
