import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString lightness decimal parsing", () => {
  it("parses comma-separated HSL strings with leading decimal point in lightness with multiple digits", () => {
    expect(parseHslaString("hsl(0, 50%, .25%)")).toEqual({
      r: 0.95625,
      g: 0.31875,
      b: 0.31875,
      a: 1,
    });
  });
});
