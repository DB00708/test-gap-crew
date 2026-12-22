import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher saturation fractional value", () => {
  it("parses HSL string with fractional saturation starting with a decimal point and multiple digits", () => {
    expect(parseHslaString("hsl(0 .12% 50%)")).not.toBeNull();
  });
});
