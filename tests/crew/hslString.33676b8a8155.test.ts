import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString space syntax lightness sign", () => {
  it("parses space-separated HSL strings with explicit positive or negative sign in lightness", () => {
    expect(parseHslaString("hsl(0 0% +100%)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseHslaString("hsl(0 0% -50%)")).toEqual({ r: 0, g: 0, b: 0, a: 1 });
  });
});
