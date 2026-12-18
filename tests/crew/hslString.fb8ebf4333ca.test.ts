import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher hue exponent", () => {
  it("parses space-separated HSL strings with multi-digit scientific notation hue exponent", () => {
    expect(parseHslaString("hsl(1e10 50% 50%)")).toEqual({
      r: 148.75,
      g: 63.75,
      b: 191.25,
      a: 1,
    });
  });
});
