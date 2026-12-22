import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString alpha keyword none in space syntax", () => {
  it("parses space-separated HSL strings with alpha set to none", () => {
    expect(parseHslaString("hsl(0 0% 0% / none)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 0,
    });
  });
});
