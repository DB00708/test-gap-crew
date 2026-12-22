import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString alpha exponential notation with multi-digit exponent in space syntax", () => {
  it("parses space-separated HSL strings with multi-digit scientific exponent in alpha component", () => {
    expect(parseHslaString("hsl(0 0% 0% / 1e-01)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0.1,
    });
  });
});
