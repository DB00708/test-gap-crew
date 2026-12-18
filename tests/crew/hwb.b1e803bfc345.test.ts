import { parseHwba } from "../../src/colorModels/hwb";

describe("parseHwba missing channel validation", () => {
  it("returns null when hue or whiteness is missing", () => {
    expect(parseHwba({ h: 180, b: 20 })).toBeNull();
    expect(parseHwba({ w: 30, b: 20 })).toBeNull();
  });
});
