import { parseHslaString } from "../../src/colorModels/hslString";

describe("hslString scientific notation hue parsing", () => {
  it("parses HSL strings with exponential notation hue containing explicit plus or minus signs", () => {
    expect(parseHslaString("hsl(1e+2, 50%, 50%)")).not.toBeNull();
    expect(parseHslaString("hsl(1e-1, 50%, 50%)")).not.toBeNull();
  });
});
