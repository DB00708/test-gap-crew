import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString lightness exponent mutator test", () => {
  it("parses space-separated HSL strings with multi-digit scientific notation exponent in lightness", () => {
    expect(parseHslaString("hsl(0 50% 1e10%)")).not.toBeNull();
  });
});
