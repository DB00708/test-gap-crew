import { parseHslaString } from "../../src/colorModels/hslString";

describe("hslString commaHslaMatcher leading characters", () => {
  it("rejects comma-separated HSL strings with leading characters before hsl or hsla", () => {
    expect(parseHslaString("prefix hsl(0, 100%, 50%)")).toBeNull();
    expect(parseHslaString("foo hsla(0, 100%, 50%, 1)")).toBeNull();
    expect(parseHslaString("invalidhsl(0, 100%, 50%)")).toBeNull();
  });
});
