import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher hue with positive sign", () => {
  it("parses space-separated HSL strings with a positive sign in hue", () => {
    expect(parseHslaString("hsl(+120 100% 50%)")).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
