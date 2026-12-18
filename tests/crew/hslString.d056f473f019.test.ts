import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString saturation decimal mutator test", () => {
  it("parses comma-separated HSL strings with multi-digit decimals in saturation", () => {
    expect(parseHslaString("hsl(0, 50.25%, 50%)")).not.toBeNull();
  });
});
