import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString space-separated syntax", () => {
  it("returns null when HSL string has leading characters before hsl", () => {
    expect(parseHslaString("invalid hsl(0 100% 50%)")).toBeNull();
  });
});
