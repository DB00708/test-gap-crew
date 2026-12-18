import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher saturation validation", () => {
  it("returns null for HSL strings with non-whitespace characters after saturation percentage", () => {
    expect(parseHslaString("hsl(0, 50%extra, 50%)")).toBeNull();
  });
});
