import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher whitespace between saturation and lightness", () => {
  it("parses space-separated HSL strings with multiple spaces between saturation and lightness", () => {
    expect(parseHslaString("hsl(0 100%  50%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
