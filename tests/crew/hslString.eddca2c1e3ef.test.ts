import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher lightness sign", () => {
  it("parses comma-separated HSL strings with explicit positive sign in lightness", () => {
    expect(parseHslaString("hsl(0, 100%, +50%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
