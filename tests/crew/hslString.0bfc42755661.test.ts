import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher scientific notation saturation", () => {
  it("parses comma-separated HSL strings with scientific notation in saturation containing digit exponents", () => {
    expect(parseHslaString("hsl(120, 1e2%, 50%)")).toEqual({
      r: 0,
      g: 255,
      b: 0,
      a: 1,
    });
  });
});
