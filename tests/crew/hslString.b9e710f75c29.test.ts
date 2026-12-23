import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher explicit signed saturation", () => {
  it("parses space-separated HSL strings with explicit plus sign in saturation", () => {
    expect(parseHslaString("hsl(120 +100% 50%)")).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
  });

  it("parses space-separated HSL strings with explicit minus sign in saturation", () => {
    expect(parseHslaString("hsl(0 -50% 50%)")).toEqual({
      r: 127.5,
      g: 127.5,
      b: 127.5,
      a: 1,
    });
  });
});
