import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher decimal saturation", () => {
  it("parses space-separated HSL strings with multi-digit decimal saturation values", () => {
    expect(parseHslaString("hsl(0 50.25% 50%)")).toEqual({
      r: 191.56875,
      g: 63.43125,
      b: 63.43125,
      a: 1,
    });
  });
});
