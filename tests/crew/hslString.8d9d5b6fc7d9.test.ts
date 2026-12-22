import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher lightness decimal", () => {
  it("parses space-separated HSL strings with leading dot and multiple decimal digits in lightness", () => {
    expect(parseHslaString("hsl(0 0% .50%)")).toEqual({
      r: 1.275,
      g: 1.275,
      b: 1.275,
      a: 1,
    });
  });
});
