import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString spaceHslaMatcher alpha sign support", () => {
  it("parses space-separated HSL strings with explicit positive sign in alpha", () => {
    expect(parseHslaString("hsl(0 0% 0% / +0.5)")).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
  });
});
