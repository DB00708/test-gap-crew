import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString space syntax end anchor", () => {
  it("returns null when space-separated HSL string has trailing characters", () => {
    expect(parseHslaString("hsl(0 0% 0%)invalid")).toBeNull();
  });
});
