import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher explicit positive sign saturation", () => {
  it("parses space-separated HSL strings with explicit plus sign in saturation", () => {
    expect(parseHslaString("hsl(120 +100% 50%)")).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
