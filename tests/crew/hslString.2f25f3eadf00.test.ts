import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher lightness decimal", () => {
  it("parses comma-separated HSL strings with decimal lightness", () => {
    expect(parseHslaString("hsl(0, 0%, 50.5%)")).toEqual({
      r: 128.775,
      g: 128.775,
      b: 128.775,
      a: 1,
    });
  });
});
