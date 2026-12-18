import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString alpha exponential notation parsing", () => {
  it("parses comma-separated HSL strings with alpha specified in exponential notation without an explicit sign", () => {
    expect(parseHslaString("hsla(0, 100%, 50%, 1e0)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
