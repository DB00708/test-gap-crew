import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher lightness scientific notation", () => {
  it("parses comma-separated HSL strings with multi-digit scientific notation in lightness", () => {
    expect(parseHslaString("hsl(0, 0%, 1e02%)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
