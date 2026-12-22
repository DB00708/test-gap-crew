import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher alpha scientific notation", () => {
  it("parses whitespace-separated HSL strings with signed scientific notation in alpha", () => {
    expect(parseHslaString("hsl(0 100% 50% / 5e-1)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    });
    expect(parseHslaString("hsl(0 100% 50% / 1e+0)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});