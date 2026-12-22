import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher alpha validation", () => {
  it("returns null for space-separated HSL strings with non-whitespace characters after alpha value", () => {
    expect(parseHslaString("hsl(0 100% 50% / 1extra)")).toBeNull();
    expect(parseHslaString("hsl(0 100% 50% / 50%extra)")).toBeNull();
  });
});
