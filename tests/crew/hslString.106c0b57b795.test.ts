import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString lightness decimal precision in comma syntax", () => {
  it("parses comma-separated HSL strings with multiple decimal places in lightness", () => {
    expect(parseHslaString("hsl(0, 0%, 50.25%)")).toEqual({
      r: 128.1375,
      g: 128.1375,
      b: 128.1375,
      a: 1,
    });
  });
});
