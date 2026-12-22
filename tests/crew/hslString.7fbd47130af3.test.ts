import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher scientific notation alpha without sign", () => {
  it("parses space-separated HSL strings with scientific notation in alpha using exponent without explicit sign", () => {
    expect(parseHslaString("hsl(0 0% 0% / 5e1%)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });
});
