import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString", () => {
  it("parses comma-separated HSL strings with exponential notation containing multi-digit exponents in alpha", () => {
    expect(parseHslaString("hsla(0, 100%, 50%, 1e-01)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.1,
    });
  });
});
