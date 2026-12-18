import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString commaHslaMatcher saturation sign support", () => {
  it("parses comma-separated HSL strings with explicit positive sign in saturation", () => {
    expect(parseHslaString("hsl(0, +100%, 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
  });
});
