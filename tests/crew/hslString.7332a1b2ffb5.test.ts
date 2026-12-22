import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher saturation scientific notation exponent", () => {
  it("parses space-separated HSL string with multi-digit exponent in saturation scientific notation", () => {
    expect(parseHslaString("hsl(0 1e-10% 50%)")).not.toBeNull();
  });
});
