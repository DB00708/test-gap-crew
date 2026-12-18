import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString with scientific notation saturation", () => {
  it("parses comma-separated HSL strings with multi-digit exponent scientific notation in saturation", () => {
    expect(parseHslaString("hsl(120, 5e10%, 50%)")).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
