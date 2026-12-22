import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString space-separated HSL alpha with multiple decimal places", () => {
  it("parses space-separated HSL strings with alpha values containing multiple decimal digits", () => {
    expect(parseHslaString("hsl(0 100% 50% / 0.25)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.25,
    });
  });
});
