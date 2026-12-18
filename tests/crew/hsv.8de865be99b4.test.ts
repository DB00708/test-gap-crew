import { parseHsva } from "../../src/colorModels/hsv";

describe("parseHsva missing channel validation", () => {
  it("returns null when hue or saturation is missing", () => {
    expect(parseHsva({ h: 180, v: 50 })).toBeNull();
    expect(parseHsva({ s: 50, v: 50 })).toBeNull();
  });
});
