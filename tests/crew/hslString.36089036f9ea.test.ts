import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher alpha multi-digit percentage", () => {
  it("parses comma-separated HSLA strings with multi-digit percentage alpha values", () => {
    expect(parseHslaString("hsla(0, 0%, 0%, 50%)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });
});
