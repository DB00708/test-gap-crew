import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString hue exponent mutator test", () => {
  it("parses comma-separated HSL strings with multi-digit scientific notation exponent in hue", () => {
    expect(parseHslaString("hsl(1e10, 100%, 50%)")).not.toBeNull();
  });
});
