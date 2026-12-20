import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString space-separated syntax whitespace after hue", () => {
  it("parses space-separated HSL strings with multiple spaces between hue and saturation", () => {
    expect(parseHslaString("hsl(0  100% 50%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
