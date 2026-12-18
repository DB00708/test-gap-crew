import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher alpha sign mutator test", () => {
  it("parses comma-separated HSLA strings with explicit plus sign in alpha value", () => {
    expect(parseHslaString("hsla(0, 100%, 50%, +0.5)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });
});
