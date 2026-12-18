import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString saturation decimal parsing", () => {
  it("parses comma-separated HSL strings with decimal saturation values", () => {
    expect(parseHslaString("hsl(0, 50.5%, 50%)")).toEqual({
      r: 191.8875,
      g: 63.1125,
      b: 63.1125,
      a: 1,
    });
  });
});
