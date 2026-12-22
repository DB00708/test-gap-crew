import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher alpha decimal without leading zero", () => {
  it("parses space-separated HSL strings with alpha values that start with a decimal point and have multiple digits", () => {
    expect(parseHslaString("hsl(0 0% 0% / .25)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0.25,
    });
  });
});
