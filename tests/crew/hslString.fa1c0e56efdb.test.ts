import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher alpha none keyword", () => {
  it("parses space-separated HSL strings with none as alpha value and rejects none%", () => {
    expect(parseHslaString("hsl(0 100% 50% / none)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0,
    });
    expect(parseHslaString("hsl(0 100% 50% / none%)")).toBeNull();
  });
});
