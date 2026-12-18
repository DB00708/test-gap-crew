import { parseHslaString } from "../../src/colorModels/hslString";

describe("hslString commaHslaMatcher trailing characters", () => {
  it("rejects comma-separated HSL strings with trailing characters after the closing parenthesis", () => {
    expect(parseHslaString("hsl(0, 100%, 50%) trailing")).toBeNull();
    expect(parseHslaString("hsla(0, 100%, 50%, 1)foo")).toBeNull();
  });
});
