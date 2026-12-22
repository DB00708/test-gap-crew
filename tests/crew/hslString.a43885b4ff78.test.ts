import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher scientific notation alpha", () => {
  it("parses space-separated HSL strings with scientific notation in alpha value", () => {
    expect(parseHslaString("hsl(0 100% 50% / 5e-1)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });
});
